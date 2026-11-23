FROM python:3.12-slim
WORKDIR /app
# OpenCV(headless)와 ffmpeg(imageio-ffmpeg 내장)를 함께 설치한다.
COPY packages/vision /app/packages/vision
COPY apps/api /app/apps/api
COPY config /app/config
RUN pip install --no-cache-dir /app/packages/vision /app/apps/api
ENV PSI_VISION_CONFIG=/app/config/vision_analysis.v1.yaml \
    PSI_VISION_DATA_DIR=/data/vision
VOLUME ["/data"]
EXPOSE 8000
CMD ["uvicorn", "psi_api.main:app", "--host", "0.0.0.0", "--port", "8000"]
