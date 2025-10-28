import os
from celery import Celery

broker_host = os.getenv("RABBITMQ_HOST", "rabbitmq")
user = os.getenv("RABBITMQ_USER", "guest")
password = os.getenv("RABBITMQ_PASS", "guest")
broker_url = f"amqp://{user}:{password}@{broker_host}//"

app = Celery('retry_worker', broker=broker_url, backend=None)

app.conf.task_acks_late = True
app.conf.broker_transport_options = {
    'queue_order_strategy': 'priority',
}
