import json
import os
import time
from celery import shared_task
from shared.clients import get_redis

DLQ_KEY = os.getenv("RABBITMQ_DLQ", "events.dlq")

@shared_task(bind=True, max_retries=3, default_retry_delay=2)
def process_event(self, payload: str):
    try:
        data = json.loads(payload)
        # simulate occasional failure
        if float(data.get("amount", 0)) < 0:
            raise ValueError("Negative amount not allowed")
        r = get_redis()
        r.incr("counters:processed")
    except Exception as e:
        try:
            self.retry(exc=e, countdown=2 ** self.request.retries)
        except Exception:
            # send to DLQ (simulate via Redis list)
            r = get_redis()
            r.lpush(f"dlq:{DLQ_KEY}", payload)
            raise
