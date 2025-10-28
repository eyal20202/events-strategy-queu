FROM python:3.11-slim
WORKDIR /app
COPY retry-worker/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY shared ./shared
COPY retry-worker/. .
CMD ["python", "worker.py"]
