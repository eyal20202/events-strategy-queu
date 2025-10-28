import os
from fastapi import FastAPI
from pydantic import BaseModel
import httpx

from shared.factory import EventFactory
from shared.clients import get_kafka_producer, get_rabbitmq_connection, get_redis

app = FastAPI(title="Event Producer")

ANALYTICS_URL = f"http://analytics-service:{os.getenv('ANALYTICS_PORT', '8001')}"

def push_kafka(payload: str):
    producer = get_kafka_producer()
    if producer:
        topic = os.getenv("KAFKA_TOPIC", "events")
        producer.send(topic, value=payload)
        producer.flush()


def push_rabbitmq(payload: str):
    conn = get_rabbitmq_connection()
    if conn:
        ch = conn.channel()
        queue = os.getenv("RABBITMQ_QUEUE", "events")
        dlq = os.getenv("RABBITMQ_DLQ", "events.dlq")
        ch.queue_declare(queue=queue, durable=True)
        ch.queue_declare(queue=dlq, durable=True)
        ch.basic_publish(exchange='', routing_key=queue, body=payload)
        conn.close()


class ProduceRequest(BaseModel):
    event_type: str
    customer_id: str
    amount: float = 0.0
    transport: str = "kafka"  # kafka | rabbitmq


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/produce")
def produce(req: ProduceRequest):
    evt = EventFactory.create(req.event_type, req.customer_id, req.amount)
    payload = evt.model_dump_json()

    # Send to message broker (Kafka or RabbitMQ)
    if req.transport == "kafka":
        push_kafka(payload)
    else:
        push_rabbitmq(payload)

    # Also send event to analytics service for storage and display
    try:
        analytics_payload = {
            "event_type": req.event_type,
            "user_id": req.customer_id,
            "metadata": {
                "amount": req.amount,
                "transport": req.transport,
                "source": "event_producer"
            }
        }
        # Send to analytics service asynchronously
        httpx.post(f"{ANALYTICS_URL}/events", json=analytics_payload, timeout=1)
    except Exception as e:
        print(f"Failed to send to analytics: {e}")

    return {"status": "enqueued", "id": evt.event_id}
