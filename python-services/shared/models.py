from pydantic import BaseModel, Field
from typing import Optional, Dict, Any
import time

class Event(BaseModel):
    event_id: str
    event_type: str
    customer_id: str
    amount: float = 0.0
    metadata: Optional[Dict[str, Any]] = None
    ts: float = Field(default_factory=lambda: time.time())
