#!/usr/bin/env python3
"""GitHub Pages 테스트 사이트(docs/)를 만든다.

    python3 build_pages.py            # → docs/  (https://sangmok1.github.io/finaljudo/)

- 지금 data/content.json 내용과 사진으로 페이지를 만든다.
- 서버가 없으므로 public/demo.js 가 /api/* 를 브라우저 안(localStorage)에서 흉내 낸다.
  → 관리자 모드 수정·사진 넣기·상담 신청·상담함을 각자 브라우저에서 테스트할 수 있음 (다른 사람과 공유 안 됨)
- 실제 운영은 server.py 를 서버에 띄워서 한다 (README 참고).
"""
import json
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
BASE = "/finaljudo"
ORIGIN = "https://sangmok1.github.io" + BASE
DEMO_PW = "test1234"
OUT = os.path.join(ROOT, "docs")

os.environ.setdefault("ADMIN_PASSWORD", "build-only-not-used")
sys.path.insert(0, ROOT)
import server  # noqa: E402

server.content = json.loads(json.dumps(server.content, ensure_ascii=False)
                            .replace('"/uploads/', '"' + ORIGIN + '/uploads/'))

shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT)

ASSETS = ("style.css", "app.js", "icons.js", "favicon.svg", "edit.css", "edit.js", "admin.css", "admin.js", "demo.js")
INJECT = ('<script>window.__BASE__=%s;window.__DEMO_PW__=%s</script>\n<script src="%s/demo.js"></script>\n'
          % (json.dumps(BASE), json.dumps(DEMO_PW), BASE))


def fix(html):
    html = re.sub(r'"/(%s)' % "|".join(re.escape(a) for a in ASSETS), r'"%s/\1' % BASE, html)
    html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex,nofollow">', 1)
    return html.replace('<script src="%s/icons.js' % BASE, INJECT + '<script src="%s/icons.js' % BASE, 1)


def write(rel, html):
    d = os.path.join(OUT, rel.strip("/"))
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
        f.write(html)


for route in server.PAGE_TITLES:
    server.build_index(route)
    html = fix(server.index_cache[route]["body"].decode("utf-8"))
    write(route, html)
    if route == "/":
        with open(os.path.join(OUT, "404.html"), "w", encoding="utf-8") as f:
            f.write(html)
with open(os.path.join(server.PUB, "admin.html"), encoding="utf-8") as f:
    write("/admin", fix(f.read()))

for a in ASSETS:
    shutil.copy2(os.path.join(server.PUB, a), os.path.join(OUT, a))
with open(os.path.join(OUT, "content.json"), "w", encoding="utf-8") as f:
    json.dump(server.content, f, ensure_ascii=False)

used = set(re.findall(r"/uploads/([a-f0-9]{24}\.(?:webp|jpg|png))", json.dumps(server.content)))
os.makedirs(os.path.join(OUT, "uploads"), exist_ok=True)
for n in used:
    src = os.path.join(server.UP_DIR, n)
    if os.path.exists(src):
        shutil.copy2(src, os.path.join(OUT, "uploads", n))
open(os.path.join(OUT, ".nojekyll"), "w").close()
print("완료: docs/ (페이지 %d개 + 관리자, 사진 %d장) → %s/" % (len(server.PAGE_TITLES), len(used), ORIGIN))
