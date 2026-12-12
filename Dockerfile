FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    PORT=8080 \
    ENABLE_SNAPSHOT_LOOP=1 \
    SNAPSHOT_REFRESH_SECONDS=600

WORKDIR /app

ARG INSTALL_TELETHON=0
COPY collector/requirements-worker.txt /app/collector/requirements-worker.txt
RUN if [ "$INSTALL_TELETHON" = "1" ]; then \
      pip install --no-cache-dir -r /app/collector/requirements-worker.txt; \
    fi

COPY . /app

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD python3 -c "import os, urllib.request; p=os.environ.get('PORT','8080'); urllib.request.urlopen(f'http://127.0.0.1:{p}/healthz', timeout=4).read()" || exit 1

CMD ["sh", "-c", "python3 collector/dev_server.py --host 0.0.0.0 --port ${PORT:-8080}"]
