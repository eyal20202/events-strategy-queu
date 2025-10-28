FROM python:3.11-slim
WORKDIR /app
COPY ui-service/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY shared ./shared
COPY ui-service/. .
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8080"]
