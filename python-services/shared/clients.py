import os
from functools import lru_cache

from redis import Redis

try:
    from kafka import KafkaProducer, KafkaConsumer  # type: ignore
except Exception:
    KafkaProducer = None  # fallback for image build before install
    KafkaConsumer = None

try:
    import pika  # type: ignore
except Exception:
    pika = None


@lru_cache(maxsize=1)
def get_redis() -> Redis:
    host = os.getenv("REDIS_HOST", "redis")
    port = int(os.getenv("REDIS_PORT", "6379"))
    db = int(os.getenv("REDIS_DB", "0"))
    return Redis(host=host, port=port, db=db, decode_responses=True)


@lru_cache(maxsize=1)
def get_kafka_producer():
    if KafkaProducer is None:
        return None
    broker = os.getenv("KAFKA_BROKER", "kafka:9092")
    return KafkaProducer(bootstrap_servers=[broker], value_serializer=lambda v: (v if isinstance(v, bytes) else str(v).encode()))


@lru_cache(maxsize=1)
def get_kafka_consumer(topic: str):
    if KafkaConsumer is None:
        return None
    broker = os.getenv("KAFKA_BROKER", "kafka:9092")
    return KafkaConsumer(topic, bootstrap_servers=[broker], auto_offset_reset="earliest", enable_auto_commit=True)


@lru_cache(maxsize=1)
def get_rabbitmq_connection():
    if pika is None:
        return None
    host = os.getenv("RABBITMQ_HOST", "rabbitmq")
    user = os.getenv("RABBITMQ_USER", "guest")
    password = os.getenv("RABBITMQ_PASS", "guest")
    credentials = pika.PlainCredentials(user, password)
    params = pika.ConnectionParameters(host=host, credentials=credentials)
    return pika.BlockingConnection(params)
