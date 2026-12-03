#!/usr/bin/env python3
"""폴더에 있는 사진을 한 번에 갤러리에 추가한다 (서버가 켜져 있어야 함).

사용:  ADMIN_PASSWORD='비번' python3 import_photos.py ~/finaljudo/photos [http://localhost:8080]

- macOS 내장 sips 로 긴 변 1600px JPEG로 줄여서 올린다 (HEIC도 가능)
- 파일 이름 순서대로 갤러리 뒤에 추가, 이미 올린 파일 이름은 건너뜀
"""
import base64
import http.cookiejar
import json
import os
import subprocess
import sys
import tempfile
import urllib.request

EXTS = (".jpg", ".jpeg", ".png", ".heic", ".webp")


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    folder = os.path.expanduser(sys.argv[1])
    base = (sys.argv[2] if len(sys.argv) > 2 else "http://localhost:8080").rstrip("/")
    pw = os.environ.get("ADMIN_PASSWORD") or sys.exit("ADMIN_PASSWORD 환경변수를 넣어주세요")
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def api(path, data=None, method=None):
        req = urllib.request.Request(base + path, method=method or ("POST" if data is not None else "GET"),
                                     data=None if data is None else json.dumps(data).encode(),
                                     headers={"Content-Type": "application/json"})
        with opener.open(req) as r:
            return json.load(r)

    api("/api/admin/login", {"password": pw})
    content = api("/api/admin/content")
    done = {g.get("from") for g in content.get("gallery", [])}
    files = sorted(f for f in os.listdir(folder) if f.lower().endswith(EXTS) and f not in done)
    if not files:
        return print("새로 올릴 사진이 없어요.")
    with tempfile.TemporaryDirectory() as tmp:
        for i, f in enumerate(files, 1):
            out = os.path.join(tmp, "o.jpg")
            subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "82", "-Z", "1600",
                            os.path.join(folder, f), "--out", out], check=True, capture_output=True)
            with open(out, "rb") as fh:
                data = "data:image/jpeg;base64," + base64.b64encode(fh.read()).decode()
            url = api("/api/admin/upload", {"data": data})["url"]
            content.setdefault("gallery", []).append({"id": "imp%d%s" % (i, os.urandom(3).hex()), "src": url, "caption": "", "from": f})
            print("[%d/%d] %s → %s" % (i, len(files), f, url))
    api("/api/admin/content", content, method="PUT")
    print("갤러리에 %d장 추가 완료" % len(files))


if __name__ == "__main__":
    main()
