FROM python:3.12-slim
WORKDIR /app
COPY server.py default-content.json ./
COPY public ./public
# 코드는 읽기 전용, 서버는 권한 없는 사용자로 실행. 데이터는 DATA_DIR(볼륨)에만 씀
RUN chmod -R a-w /app && useradd --no-create-home --shell /usr/sbin/nologin app \
 && mkdir -p /data && chown app /data
USER app
ENV HOST=0.0.0.0 PORT=8080 DATA_DIR=/data TRUST_PROXY=1 PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
CMD ["python3", "server.py"]
