import os
import pika
from shared.clients import get_rabbitmq_connection
from tasks import process_event

QUEUE = os.getenv("RABBITMQ_QUEUE", "events")


def main():
    conn = get_rabbitmq_connection()
    if not conn:
        raise RuntimeError("RabbitMQ client not available")
    ch = conn.channel()
    ch.queue_declare(queue=QUEUE, durable=True)

    def callback(ch, method, properties, body):
        process_event.delay(body.decode())
        ch.basic_ack(delivery_tag=method.delivery_tag)

    ch.basic_qos(prefetch_count=1)
    ch.basic_consume(queue=QUEUE, on_message_callback=callback)
    print("Retry worker waiting for messages...")
    ch.start_consuming()


if __name__ == "__main__":
    main()
