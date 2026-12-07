#!/usr/bin/env python3
"""유도관 홈페이지 서버 (Python 표준 라이브러리만 사용, 설치할 패키지 없음).

- 공개 사이트:  /           (콘텐츠를 HTML에 넣어서 한 번에 내려줌 → 추가 요청 없음)
- 관리자:      /admin      (ADMIN_PASSWORD 로 로그인)
- 데이터:      DATA_DIR/content.json, inquiries.json, uploads/

실행:  ADMIN_PASSWORD='8자이상비번' python3 server.py   →  http://localhost:8080
환경변수:
  ADMIN_PASSWORD  관리자 비밀번호 (필수, 8자 이상)
  DATA_DIR        데이터 폴더 (기본 ./data) — 배포 시 영구 디스크 경로로 지정
  PORT / HOST     기본 8080 / 127.0.0.1 (컨테이너에서는 HOST=0.0.0.0)
  TRUST_PROXY     1 이면 X-Forwarded-For 로 방문자 IP 판단 (프록시 뒤에 있을 때)
  SITE_MODE       live 이면 관리자 저장 버튼이 "전체 저장 · 배포"로 표시 (실제 서버에서 켜기)
"""
import base64
import gzip
import html
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import sys
import threading
import time
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(ROOT, "public")
DATA_DIR = os.path.abspath(os.environ.get("DATA_DIR", os.path.join(ROOT, "data")))
UP_DIR = os.path.join(DATA_DIR, "uploads")
F_CONTENT = os.path.join(DATA_DIR, "content.json")
F_INQ = os.path.join(DATA_DIR, "inquiries.json")
PORT = int(os.environ.get("PORT", "8080"))
HOST = os.environ.get("HOST", "127.0.0.1")
TRUST_PROXY = os.environ.get("TRUST_PROXY") == "1"
PW = os.environ.get("ADMIN_PASSWORD", "")

if len(PW) < 8:
    sys.exit("ADMIN_PASSWORD 환경변수(8자 이상)를 설정하세요.\n예) ADMIN_PASSWORD='mypassword123' python3 server.py")

os.makedirs(UP_DIR, exist_ok=True)
LOCK = threading.Lock()
SESSION_SEC = 12 * 3600
LIST_KEYS = ("values", "programs", "notices", "gallery", "reviews", "flow", "steps", "faqs")
PAGE_TITLES = {"/": "", "/introduction": "관장 프로필", "/introduction/profile": "관장 프로필",
               "/introduction/location": "오시는 길", "/lesson": "프로그램", "/lesson/program": "프로그램",
               "/lesson/timetable": "시간표", "/contact": "상담안내", "/board": "공지사항",
               "/board/notice": "공지사항", "/board/gallery": "갤러리"}
OBJ_KEYS = ("site", "coach", "timetable")
UPLOAD_RE = re.compile(r"^[a-f0-9]{24}\.(webp|jpg|png)$")
DATAURL_RE = re.compile(r"^data:image/(webp|jpeg|png);base64,([A-Za-z0-9+/=]+)$")
MAGIC = {"webp": (b"RIFF", 0), "jpeg": (b"\xff\xd8\xff", 0), "png": (b"\x89PNG", 0)}

# 네이버 블로그 글 가져오기 / 방문자 카운트
F_VISITS = os.path.join(DATA_DIR, "visits.json")
NAVER_UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
            "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
NAVER_IMG_RE = re.compile(r"^https://(?:postfiles|blogfiles|mblogthumb-phinf)\.pstatic\.net/[\w./%\-]+$")
BOT_RE = re.compile(r"bot|crawl|spider|slurp|facebookexternalhit|embed|preview|monitor|"
                    r"curl|wget|python-requests|headless|lighthouse|pingdom|uptime", re.I)
VISIT_SALT = hashlib.sha256(("fj-visit-salt|" + PW).encode()).digest()
try:
    INQUIRY_MASK_DAYS = int(os.environ.get("INQUIRY_MASK_DAYS", "7"))   # 0 이면 끔
except ValueError:
    INQUIRY_MASK_DAYS = 7


DEFAULT_SUB = {"introduction": "profile", "lesson": "program", "board": "notice"}


def menu_title(site, route):
    """관리자가 바꾼 메뉴 이름(site.menu)이 있으면 브라우저 탭 제목에 사용."""
    if route not in PAGE_TITLES or route == "/":
        return ""
    segs = route.strip("/").split("/")
    top_id, sub_id = segs[0], (segs[1] if len(segs) > 1 else DEFAULT_SUB.get(segs[0]))
    for m in site.get("menu") or []:
        if not isinstance(m, dict) or m.get("id") != top_id:
            continue
        if not sub_id:
            return str(m.get("label") or "").strip()
        for sm in m.get("sub") or []:
            if isinstance(sm, dict) and sm.get("id") == sub_id:
                return str(sm.get("label") or "").strip()
    return ""


def read_json(path, fallback):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return fallback


def write_json(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


# ---------- 네이버 블로그 글 가져오기 ----------
def naver_ids(url):
    """붙여넣은 주소에서 블로그 아이디·글 번호만 뽑는다 (다른 주소는 못 가져감)."""
    url = str(url or "").strip()
    a, b = re.search(r"blogId=([A-Za-z0-9_\-]+)", url), re.search(r"logNo=(\d+)", url)
    if a and b:
        return a.group(1), b.group(1)
    m = re.search(r"(?:^|//|\.)blog\.naver\.com/([A-Za-z0-9_\-]+)/(\d+)", url)
    if m:
        return m.group(1), m.group(2)
    return None, None


def naver_get(url, binary=False, limit=12_000_000):
    req = urllib.request.Request(url, headers={
        "User-Agent": NAVER_UA, "Accept-Language": "ko",
        "Referer": "https://blog.naver.com/"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            data = r.read(limit + 1)
    except Exception:
        raise ApiError(502, "네이버에서 글을 불러오지 못했어요 (주소·네트워크를 확인해 주세요)")
    if len(data) > limit:
        raise ApiError(400, "파일이 너무 큽니다")
    return data if binary else data.decode("utf-8", "replace")


def _naver_fs(m):
    """<span class="... se-fs-fs19 ...">  → 글자 크기(px)를 인라인 style로 보존."""
    tag = m.group(0)
    fs = re.search(r"se-fs-fs(\d+)", tag)
    if not fs:
        return tag
    px = "font-size:%spx" % fs.group(1)
    if 'style="' in tag:
        return re.sub(r'style="([^"]*)"',
                      lambda s: 'style="%s"' % (px if not s.group(1).strip() else s.group(1).rstrip(";") + ";" + px),
                      tag, count=1)
    return tag[:-1] + ' style="%s">' % px


def naver_inline(inner):
    """문단 안의 서식(색·굵게·글자크기 등)은 살리고 네이버 고유 class/id만 정리."""
    s = inner.replace("​", "")
    s = re.sub(r"<span[^>]*>", _naver_fs, s)   # 글자 크기 보존 (class 지우기 전에)
    s = re.sub(r'\s+id="[^"]*"', "", s)
    s = re.sub(r'\s+class="[^"]*"', "", s)
    s = re.sub(r'\s*style=""', "", s)
    s = re.sub(r"<span\s*>(.*?)</span>", r"\1", s, flags=re.S)   # 빈 span 벗기기
    s = re.sub(r"[ \t]{2,}", " ", s)
    return s.strip()


def naver_parse(blog_id, log_no):
    h = naver_get("https://blog.naver.com/PostView.naver?blogId=%s&logNo=%s" % (blog_id, log_no))
    mt = re.search(r'"og:title"\s+content="([^"]*)"', h) or re.search(r'property="og:title" content="([^"]*)"', h)
    title = html.unescape(mt.group(1)).strip() if mt else ""
    mc = (re.search(r'<div class="se-main-container">(.*?)<div class="se_popularPosts', h, re.S)
          or re.search(r'<div class="se-main-container">(.*)', h, re.S))
    if not mc:
        raise ApiError(400, "본문을 찾지 못했어요. '전체공개'로 열려 있는 글인지 확인해 주세요.")
    bh = mc.group(1)
    # 텍스트 문단과 이미지를 '나온 순서대로' 블록으로 뽑는다 (지도·해시태그는 제외)
    blocks, imgs, seen = [], [], set()
    pat = re.compile(
        r'(<p class="se-text-paragraph[^>]*>)(.*?)</p>'
        r'|(?:data-lazy-src|src)="(https://(?:postfiles|blogfiles)\.pstatic\.net/[^"?]+)(?:\?[^"]*)?"',
        re.S)
    for m in pat.finditer(bh):
        if m.group(1) is not None:
            ptag, inner = m.group(1), m.group(2)
            plain = html.unescape(re.sub(r"<[^>]+>", "", inner)).replace("​", "").strip()
            if re.match(r"^(#[^\s#]+\s*)+$", plain):   # 해시태그만 있는 줄은 제외
                continue
            am = re.search(r"se-text-paragraph-align-(\w+)", ptag)
            align = am.group(1) if am and am.group(1) in ("center", "right", "justify") else ""
            if plain:
                blocks.append({"type": "text", "html": naver_inline(inner), "align": align, "text": plain})
            else:   # 빈 문단 = 블로그의 빈 줄 간격 → 보존
                blocks.append({"type": "text", "html": "", "align": align, "text": "", "blank": True})
        elif m.group(3):
            u = m.group(3)
            if u.endswith(".gif") or u in seen:   # 같은 이미지(src+lazy) 중복 제거
                continue
            seen.add(u)
            blocks.append({"type": "image", "src": u})
            imgs.append(u)
    while blocks and blocks[0].get("blank"):   # 맨 앞/뒤 빈 줄 제거
        blocks.pop(0)
    while blocks and blocks[-1].get("blank"):
        blocks.pop()
    body = "\n".join(b["text"] for b in blocks if b["type"] == "text").strip()
    md = re.search(r'se_publishDate[^>]*>\s*(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.', h)
    date = "%s-%02d-%02d" % (md.group(1), int(md.group(2)), int(md.group(3))) if md else time.strftime("%Y-%m-%d")
    if not title and not blocks:
        raise ApiError(400, "글 내용을 읽지 못했어요. '전체공개' 글인지 확인해 주세요.")
    return {"title": title, "date": date, "body": body, "blocks": blocks[:120], "images": imgs[:40]}


def naver_image(base, bytes_=False, width=966):
    # 네이버는 정해진 폭만 허용: 원본은 postfiles w966, 썸네일은 mblogthumb w420
    if not NAVER_IMG_RE.match(str(base or "")):
        raise ApiError(400, "네이버 블로그 이미지 주소만 받습니다")
    url = base
    if width <= 500:
        url = re.sub(r"//(?:postfiles|blogfiles)\.pstatic\.net", "//mblogthumb-phinf.pstatic.net", url)
    return naver_get(url + "?type=w%d" % width, binary=bytes_, limit=9_000_000)


# ---------- 방문자 카운트 ----------
def record_visit(ip, ua):
    if BOT_RE.search(ua or ""):
        return
    day = time.strftime("%Y-%m-%d")
    hh = hashlib.sha256(VISIT_SALT + (ip or "").encode()).hexdigest()[:16]
    with LOCK:
        if visits.get("day") != day:
            visits["day"], visits["today"], visits["ips"] = day, 0, []
        if hh in visits["ips"]:
            return
        visits["ips"].append(hh)
        if len(visits["ips"]) > 100000:
            visits["ips"] = visits["ips"][-50000:]
        visits["today"] += 1
        visits["total"] = visits.get("total", 0) + 1
        write_json(F_VISITS, visits)


def visit_stats():
    day = time.strftime("%Y-%m-%d")
    today = visits.get("today", 0) if visits.get("day") == day else 0
    return today, visits.get("total", 0)


# ---------- 상담 개인정보 보호: 접수 N일 지난 전화번호는 뒤 4자리만 남기고 영구 마스킹 ----------
def mask_phone(p):
    digits = re.sub(r"\D", "", p or "")
    if len(digits) <= 4:
        return p
    hide = len(digits) - 4
    out, di = [], 0
    for ch in p:
        if ch.isdigit():
            out.append("*" if di < hide else ch)
            di += 1
        else:
            out.append(ch)
    return "".join(out)


def mask_old_inquiries():
    if INQUIRY_MASK_DAYS <= 0:
        return 0
    cutoff = time.time() * 1000 - INQUIRY_MASK_DAYS * 86_400_000
    changed = 0
    with LOCK:
        for it in inquiries:
            if not it.get("masked") and it.get("createdAt", 0) < cutoff and it.get("phone"):
                it["phone"] = mask_phone(it["phone"])
                it["masked"] = True
                changed += 1
        if changed:
            write_json(F_INQ, inquiries)
    return changed


with open(os.path.join(ROOT, "default-content.json"), encoding="utf-8") as f:
    DEFAULT = json.load(f)
content = read_json(F_CONTENT, None)
if not isinstance(content, dict):
    content = json.loads(json.dumps(DEFAULT))
    write_json(F_CONTENT, content)
inquiries = read_json(F_INQ, [])
visits = read_json(F_VISITS, None)
if not isinstance(visits, dict):
    visits = {"day": "", "today": 0, "total": 0, "ips": []}
visits.setdefault("ips", [])
mask_old_inquiries()   # 시작 시 7일 지난 번호 마스킹

sessions = {}   # token -> 만료시각
hits = {}       # key -> [시각...]  (요청 횟수 제한용)
index_cache = {}


def limited(key, max_n, window):
    now = time.time()
    with LOCK:
        arr = [t for t in hits.get(key, []) if now - t < window]
        arr.append(now)
        hits[key] = arr
        if len(hits) > 5000:  # 메모리 보호
            for k in list(hits)[:2500]:
                hits.pop(k, None)
        return len(arr) > max_n


def esc_html(s):
    return (str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            .replace('"', "&quot;").replace("'", "&#39;"))


def normalize(data):
    """관리자가 보낸 콘텐츠를 기본 구조에 맞춰 정리한다."""
    if not isinstance(data, dict):
        raise ValueError("잘못된 데이터")
    out = {}
    for k in OBJ_KEYS:
        v = data.get(k, DEFAULT[k])
        out[k] = v if isinstance(v, dict) else DEFAULT[k]
    for k in LIST_KEYS:
        v = data.get(k, [])
        out[k] = [x for x in v if isinstance(x, dict)] if isinstance(v, list) else []
    return out


def build_index(route):
    with open(os.path.join(PUB, "index.html"), encoding="utf-8") as f:
        tpl = f.read()
    s = content.get("site", {})
    name = s.get("name") or "유도관"
    page = PAGE_TITLES.get(route, "")
    page = menu_title(s, route) or page
    title = (page + " | " + name) if page else name + (" | " + s["seoSuffix"] if s.get("seoSuffix") else "")
    desc = s.get("description") or re.sub(r"\*\*|\n", " ", s.get("heroSub", "")).strip()
    og = s.get("heroImage") or (content["gallery"][0].get("src", "") if content.get("gallery") else "")
    data = json.dumps(content, ensure_ascii=False).replace("<", "\\u003c") \
        .replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    html = (tpl.replace("{{TITLE}}", esc_html(title)).replace("{{DESC}}", esc_html(desc))
            .replace("{{OGIMG}}", esc_html(og))
            .replace("<!--DATA-->", "<script>window.__C__=" + data + "</script>"))
    for a in ("style.css", "app.js", "icons.js"):
        try:
            v = int(os.path.getmtime(os.path.join(PUB, a)))
        except OSError:
            v = 0
        html = html.replace('"/%s"' % a, '"/%s?v=%d"' % (a, v))
    body = html.encode("utf-8")
    index_cache[route] = dict(body=body, gz=gzip.compress(body, 6),
                              etag='"' + hashlib.md5(body).hexdigest() + '"')


class ApiError(Exception):
    def __init__(self, status, msg):
        super().__init__(msg)
        self.status = status


class Handler(BaseHTTPRequestHandler):
    server_version = "judo"
    sys_version = ""

    def log_message(self, fmt, *args):
        if os.environ.get("QUIET") != "1":
            sys.stderr.write("%s %s\n" % (self.log_date_time_string(), fmt % args))

    # ---------- 공통 ----------
    def client_ip(self):
        if TRUST_PROXY:
            xff = self.headers.get("X-Forwarded-For", "")
            if xff:
                return xff.split(",")[0].strip()
        return self.client_address[0]

    def base_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")

    def send_bytes(self, code, body, ctype, cache="no-store", etag=None, gz=None, extra=None):
        accepts_gz = "gzip" in self.headers.get("Accept-Encoding", "")
        if gz is None and accepts_gz and len(body) > 1024 and re.search(r"text|json|javascript|svg", ctype):
            gz = gzip.compress(body, 6)
        use_gz = accepts_gz and gz is not None
        payload = gz if use_gz else body
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", cache)
        if etag:
            self.send_header("ETag", etag)
        if use_gz:
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.base_headers()
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(payload)

    def json(self, code, obj, extra=None):
        self.send_bytes(code, json.dumps(obj, ensure_ascii=False).encode(), "application/json; charset=utf-8",
                        extra=extra)

    def not_found(self):
        self.send_bytes(404, "페이지를 찾을 수 없습니다.".encode(), "text/plain; charset=utf-8")

    def body_json(self, limit):
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            raise ApiError(400, "잘못된 요청")
        if n > limit:
            raise ApiError(413, "용량이 너무 큽니다")
        if "application/json" not in self.headers.get("Content-Type", ""):
            raise ApiError(415, "JSON 요청만 받습니다")
        try:
            return json.loads(self.rfile.read(n) or b"{}")
        except ValueError:
            raise ApiError(400, "잘못된 요청")

    def serve_file(self, path, max_age):
        try:
            st = os.stat(path)
        except OSError:
            return self.not_found()
        if not os.path.isfile(path):
            return self.not_found()
        ctype = mimetypes.guess_type(path)[0]
        if not ctype:
            return self.not_found()
        if ctype.startswith("text/") or ctype.endswith("javascript"):
            ctype += "; charset=utf-8"
        etag = '"%x-%x"' % (st.st_size, int(st.st_mtime))
        if self.headers.get("If-None-Match") == etag:
            self.send_response(304)
            self.base_headers()
            self.end_headers()
            return
        with open(path, "rb") as f:
            body = f.read()
        self.send_bytes(200, body, ctype, cache=("public, max-age=%d" % max_age) if max_age else "no-cache", etag=etag)

    # ---------- 세션 ----------
    def token(self):
        for part in self.headers.get("Cookie", "").split(";"):
            k, _, v = part.strip().partition("=")
            if k == "fj_s":
                return v
        return ""

    def is_admin(self):
        t = self.token()
        exp = sessions.get(t) if t else None
        if exp and exp > time.time():
            return True
        sessions.pop(t, None)
        return False

    def cookie(self, value, max_age):
        secure = "; Secure" if self.headers.get("X-Forwarded-Proto") == "https" else ""
        return "fj_s=%s; Path=/; HttpOnly; SameSite=Strict; Max-Age=%d%s" % (value, max_age, secure)

    # ---------- 라우팅 ----------
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        self.handle_any()

    def do_POST(self):
        self.handle_any()

    def do_PUT(self):
        self.handle_any()

    def do_PATCH(self):
        self.handle_any()

    def do_DELETE(self):
        self.handle_any()

    def handle_any(self):
        try:
            path = urllib.parse.unquote(urllib.parse.urlsplit(self.path).path)
            self.route(path, self.command)
        except ApiError as e:
            self.json(e.status, {"error": str(e)})
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:  # noqa
            sys.stderr.write("ERROR %r\n" % e)
            try:
                self.json(500, {"error": "서버 오류"})
            except Exception:
                pass

    def route(self, p, m):
        if m in ("GET", "HEAD"):
            route = "/" if p in ("/", "/index.html") else p.rstrip("/")
            if route in PAGE_TITLES:
                return self.send_index(route)
            if p in ("/admin", "/admin/"):
                return self.serve_file(os.path.join(PUB, "admin.html"), 0)
            if p.startswith("/uploads/"):
                name = p[len("/uploads/"):]
                if not UPLOAD_RE.match(name):
                    return self.not_found()
                return self.serve_file(os.path.join(UP_DIR, name), 31536000)
        if p == "/api/inquiry" and m == "POST":
            return self.post_inquiry()
        if p.startswith("/api/admin/"):
            return self.admin(p[len("/api/admin/"):], m)
        if m in ("GET", "HEAD"):
            full = os.path.normpath(os.path.join(PUB, p.lstrip("/")))
            if not full.startswith(PUB + os.sep) or os.path.basename(full).startswith("."):
                return self.not_found()
            return self.serve_file(full, 0 if full.endswith((".js", ".css", ".html")) else 3600)
        raise ApiError(405, "허용되지 않는 요청")

    def send_index(self, route):
        if self.command == "GET" and not self.is_admin():
            record_visit(self.client_ip(), self.headers.get("User-Agent", ""))
        with LOCK:
            if route not in index_cache:
                build_index(route)
            c = index_cache[route]
        if self.headers.get("If-None-Match") == c["etag"]:
            self.send_response(304)
            self.base_headers()
            self.end_headers()
            return
        self.send_bytes(200, c["body"], "text/html; charset=utf-8", cache="no-cache", etag=c["etag"], gz=c["gz"])

    # ---------- 상담 신청 (공개) ----------
    def post_inquiry(self):
        b = self.body_json(10_000)
        if b.get("website"):  # 스팸봇용 숨은 칸
            return self.json(200, {"ok": True})
        if limited("inq:" + self.client_ip(), 5, 3600):
            raise ApiError(429, "잠시 후 다시 시도해 주세요")

        def s(k, n):
            return str(b.get(k) or "").strip()[:n]
        name, phone = s("name", 40), s("phone", 30)
        if not name or not re.fullmatch(r"[0-9+\-() ]{8,30}", phone):
            raise ApiError(400, "이름과 연락처를 정확히 입력해 주세요")
        if b.get("agree") is not True:
            raise ApiError(400, "개인정보 수집에 동의해 주세요")
        item = {"id": secrets.token_hex(8), "createdAt": int(time.time() * 1000), "status": "new",
                "name": name, "phone": phone, "program": s("program", 60), "time": s("time", 100),
                "message": s("message", 1000)}
        with LOCK:
            inquiries.insert(0, item)
            del inquiries[2000:]
            write_json(F_INQ, inquiries)
        self.json(200, {"ok": True})

    # ---------- 관리자 ----------
    def admin(self, r, m):
        if r == "login" and m == "POST":
            if limited("login:" + self.client_ip(), 8, 900):
                raise ApiError(429, "로그인 시도가 너무 많습니다. 15분 뒤 다시 시도하세요")
            b = self.body_json(10_000)
            if not hmac.compare_digest(hashlib.sha256(str(b.get("password", "")).encode()).digest(),
                                       hashlib.sha256(PW.encode()).digest()):
                raise ApiError(401, "비밀번호가 올바르지 않습니다")
            t = secrets.token_hex(32)
            with LOCK:
                now = time.time()
                for k in [k for k, v in sessions.items() if v < now]:
                    sessions.pop(k, None)
                sessions[t] = now + SESSION_SEC
            return self.json(200, {"ok": True}, extra={"Set-Cookie": self.cookie(t, SESSION_SEC)})

        if not self.is_admin():
            raise ApiError(401, "로그인이 필요합니다")

        if r == "logout" and m == "POST":
            sessions.pop(self.token(), None)
            return self.json(200, {"ok": True}, extra={"Set-Cookie": self.cookie("", 0)})
        if r == "status" and m == "GET":
            today, total = visit_stats()
            return self.json(200, {"live": os.environ.get("SITE_MODE") == "live",
                                   "newInquiries": sum(1 for x in inquiries if x.get("status") == "new"),
                                   "visitsToday": today, "visitsTotal": total})
        if r == "naver/import" and m == "POST":
            bid, lno = naver_ids(self.body_json(2000).get("url"))
            if not bid:
                raise ApiError(400, "네이버 블로그 글 주소를 넣어주세요 (예: https://blog.naver.com/아이디/글번호)")
            return self.json(200, naver_parse(bid, lno))
        if r == "naver/thumb" and m == "GET":
            base = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query).get("u", [""])[0]
            raw = naver_image(base, bytes_=True, width=420)
            return self.send_bytes(200, raw, "image/jpeg", cache="private, max-age=600")
        if r == "naver/grab" and m == "POST":
            srcs = self.body_json(20000).get("srcs") or []
            out = []
            for base in srcs[:30]:
                try:
                    raw = naver_image(base, bytes_=True, width=966)
                except ApiError:
                    continue
                if raw[:3] == b"\xff\xd8\xff":
                    ext = "jpg"
                elif raw[:4] == b"\x89PNG":
                    ext = "png"
                elif raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
                    ext = "webp"
                else:
                    continue
                if len(raw) > 8_000_000:
                    continue
                name = secrets.token_hex(12) + "." + ext
                with open(os.path.join(UP_DIR, name), "wb") as f:
                    f.write(raw)
                out.append({"src": base, "url": "/uploads/" + name})
            return self.json(200, {"images": out})
        if r == "content" and m == "GET":
            return self.json(200, content)
        if r == "content" and m == "PUT":
            data = normalize(self.body_json(3_000_000))
            with LOCK:
                content.clear()
                content.update(data)
                write_json(F_CONTENT, content)
                index_cache.clear()
            return self.json(200, {"ok": True})
        if r == "upload" and m == "POST":
            return self.upload()
        if r == "inquiries" and m == "GET":
            mask_old_inquiries()
            return self.json(200, inquiries)
        if r.startswith("inquiries/"):
            iid = r[len("inquiries/"):]
            with LOCK:
                item = next((x for x in inquiries if x["id"] == iid), None)
                if not item:
                    raise ApiError(404, "없는 항목")
                if m == "PATCH":
                    st = self.body_json(1000).get("status")
                    if st not in ("new", "done"):
                        raise ApiError(400, "잘못된 상태")
                    item["status"] = st
                elif m == "DELETE":
                    inquiries.remove(item)
                else:
                    raise ApiError(405, "허용되지 않는 요청")
                write_json(F_INQ, inquiries)
            return self.json(200, {"ok": True})
        if r == "backup" and m == "GET":
            body = json.dumps(content, ensure_ascii=False, indent=1).encode()
            fn = "backup-%s.json" % time.strftime("%Y%m%d")
            return self.send_bytes(200, body, "application/json; charset=utf-8",
                                   extra={"Content-Disposition": 'attachment; filename="%s"' % fn})
        if r == "cleanup" and m == "POST":
            used = set(re.findall(r"/uploads/([a-f0-9]{24}\.(?:webp|jpg|png))", json.dumps(content)))
            removed = 0
            for name in os.listdir(UP_DIR):
                fp = os.path.join(UP_DIR, name)
                if UPLOAD_RE.match(name) and name not in used and time.time() - os.path.getmtime(fp) > 3600:
                    os.remove(fp)
                    removed += 1
            return self.json(200, {"removed": removed})
        raise ApiError(404, "없는 API")

    def upload(self):
        b = self.body_json(12_000_000)
        mt = DATAURL_RE.match(str(b.get("data", "")))
        if not mt:
            raise ApiError(400, "jpg/png/webp 이미지만 올릴 수 있습니다")
        kind = mt.group(1)
        raw = base64.b64decode(mt.group(2))
        sig, off = MAGIC[kind]
        if raw[off:off + len(sig)] != sig or len(raw) > 8_000_000:
            raise ApiError(400, "이미지 파일이 올바르지 않습니다")
        name = secrets.token_hex(12) + "." + {"jpeg": "jpg"}.get(kind, kind)
        with open(os.path.join(UP_DIR, name), "wb") as f:
            f.write(raw)
        self.json(200, {"url": "/uploads/" + name})


if __name__ == "__main__":
    mimetypes.add_type("image/webp", ".webp")
    mimetypes.add_type("text/javascript", ".js")
    srv = ThreadingHTTPServer((HOST, PORT), Handler)
    srv.daemon_threads = True
    print("http://%s:%d  (관리자: /admin, 데이터: %s)" % ("localhost" if HOST == "127.0.0.1" else HOST, PORT, DATA_DIR))
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
