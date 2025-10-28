import uuid
from .models import Event

class EventFactory:
    @staticmethod
    def create(event_type: str, customer_id: str, amount: float = 0.0, metadata=None) -> Event:
        return Event(event_id=str(uuid.uuid4()), event_type=event_type, customer_id=customer_id, amount=amount, metadata=metadata or {})
