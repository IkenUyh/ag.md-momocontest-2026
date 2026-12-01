# Image backend FastAPI kèm module ai/. Build từ gốc repo:
#   docker build -f deploy/backend.Dockerfile .
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Tesseract đọc số trong ảnh để che trước khi gửi model (ai/pii_image.py), gói eng đi kèm tesseract-ocr
RUN apt-get update     && apt-get install -y --no-install-recommends tesseract-ocr     && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt backend/requirements.txt
RUN pip install -r backend/requirements.txt

COPY backend/ backend/
COPY ai/ ai/

# Chạy bằng user thường, thư mục /data chứa ảnh người dùng đồng ý lưu
RUN useradd --create-home --uid 10001 app \
    && mkdir -p /data/uploads \
    && chown -R app:app /data
USER app

WORKDIR /app/backend
EXPOSE 8000

# Một worker vì bộ giới hạn tần suất giữ trạng thái trong bộ nhớ của tiến trình
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
