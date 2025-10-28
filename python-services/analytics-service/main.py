import os
import json
from datetime import datetime, timedelta
from typing import Dict, List, Optional
from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel
from shared.clients import get_redis

app = FastAPI(title="Analytics Service", version="1.0.0")

# Pydantic models for request/response
class EventData(BaseModel):
    event_type: str
    user_id: Optional[str] = None
    session_id: Optional[str] = None
    metadata: Optional[Dict] = None
    timestamp: Optional[datetime] = None

class MetricsResponse(BaseModel):
    total_events: int
    unique_users: int
    unique_sessions: int
    events_by_type: Dict[str, int]
    events_per_day: Dict[str, int]
    top_users: List[Dict[str, int]]

class DailyStats(BaseModel):
    date: str
    total_events: int
    unique_users: int
    unique_sessions: int
    event_types: Dict[str, int]

@app.get("/events/recent")
def get_recent_events(limit: int = Query(50, ge=1, le=200, description="Number of recent events to retrieve")):
    """Get recent events from Redis"""
    try:
        r = get_redis()
        events = []

        # Get recent event keys (sorted by timestamp in key name)
        # This is a simple approach - in production you'd want a more efficient method
        for key in r.scan_iter(match="events:list:*", count=limit * 2):
            try:
                event_data = r.get(key)
                if event_data:
                    event = json.loads(event_data)
                    events.append(event)

                    # Stop if we have enough events
                    if len(events) >= limit:
                        break
            except (json.JSONDecodeError, ValueError):
                # Skip invalid events
                continue

        # Sort by timestamp (most recent first) and limit
        events.sort(key=lambda x: x.get('ts', 0), reverse=True)

        return {"events": events[:limit]}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get recent events: {str(e)}")

@app.get("/metrics")
def metrics():
    r = get_redis()
    total = int(r.get("counters:total") or 0)
    unique = r.pfcount("customers:unique")
    return {"total": total, "unique_customers": unique}

@app.post("/events")
def collect_event(event: EventData):
    """Collect analytics events"""
    r = get_redis()
    timestamp = event.timestamp or datetime.utcnow()
    date_str = timestamp.strftime("%Y-%m-%d")

    # Increment total counter
    r.incr("counters:total")

    # Track unique users
    if event.user_id:
        r.pfadd("users:unique", event.user_id)
        r.incr(f"users:{event.user_id}:events")

    # Track unique sessions
    if event.session_id:
        r.pfadd("sessions:unique", event.session_id)
        r.incr(f"sessions:{event.session_id}:events")

    # Track events by type
    r.incr(f"events:type:{event.event_type}")

    # Track events by day
    r.incr(f"events:day:{date_str}")
    r.incr(f"events:day:{date_str}:type:{event.event_type}")

    # Store individual event (keep last 1000 events)
    event_key = f"events:list:{timestamp.isoformat()}"
    r.setex(event_key, 86400, event.json())  # Expire after 24h

    return {"status": "collected", "timestamp": timestamp}

@app.get("/analytics/detailed", response_model=MetricsResponse)
def get_detailed_analytics(
    days: int = Query(7, ge=1, le=30, description="Number of days to analyze")
):
    """Get detailed analytics for the specified number of days"""
    r = get_redis()
    end_date = datetime.utcnow()
    start_date = end_date - timedelta(days=days)

    # Get total events
    total_events = int(r.get("counters:total") or 0)

    # Get unique users and sessions
    unique_users = r.pfcount("users:unique")
    unique_sessions = r.pfcount("sessions:unique")

    # Get events by type
    events_by_type = {}
    for key in r.scan_iter(match="events:type:*"):
        event_type = key.decode().split(":")[2]
        count = int(r.get(key) or 0)
        events_by_type[event_type] = count

    # Get events per day
    events_per_day = {}
    for i in range(days):
        date = (start_date + timedelta(days=i)).strftime("%Y-%m-%d")
        count = int(r.get(f"events:day:{date}") or 0)
        events_per_day[date] = count

    # Get top users by event count
    top_users = []
    for key in r.scan_iter(match="users:*:events"):
        user_id = key.decode().split(":")[1]
        count = int(r.get(key) or 0)
        top_users.append({"user_id": user_id, "event_count": count})

    top_users.sort(key=lambda x: x["event_count"], reverse=True)
    top_users = top_users[:10]  # Top 10 users

    return MetricsResponse(
        total_events=total_events,
        unique_users=unique_users,
        unique_sessions=unique_sessions,
        events_by_type=events_by_type,
        events_per_day=events_per_day,
        top_users=top_users
    )

@app.get("/analytics/daily/{date}", response_model=DailyStats)
def get_daily_stats(date: str):
    """Get detailed stats for a specific date"""
    r = get_redis()
    try:
        datetime.strptime(date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")

    # Get total events for the day
    total_events = int(r.get(f"events:day:{date}") or 0)

    # Get unique users for the day
    unique_users = r.pfcount(f"users:day:{date}")

    # Get unique sessions for the day
    unique_sessions = r.pfcount(f"sessions:day:{date}")

    # Get events by type for the day
    event_types = {}
    for key in r.scan_iter(match=f"events:day:{date}:type:*"):
        event_type = key.decode().split(":")[3]
        count = int(r.get(key) or 0)
        event_types[event_type] = count

    return DailyStats(
        date=date,
        total_events=total_events,
        unique_users=unique_users,
        unique_sessions=unique_sessions,
        event_types=event_types
    )

@app.get("/analytics/export")
def export_analytics(
    format: str = Query("json", regex="^(json|csv)$", description="Export format"),
    days: int = Query(7, ge=1, le=30, description="Number of days to export")
):
    """Export analytics data in JSON or CSV format"""
    # Get detailed analytics data
    analytics_data = {
        "total_events": int(get_redis().get("counters:total") or 0),
        "unique_users": get_redis().pfcount("users:unique"),
        "unique_sessions": get_redis().pfcount("sessions:unique"),
        "events_by_type": {},
        "events_per_day": {},
        "top_users": []
    }

    # Get events by type
    for key in get_redis().scan_iter(match="events:type:*"):
        event_type = key.decode().split(":")[2]
        count = int(get_redis().get(key) or 0)
        analytics_data["events_by_type"][event_type] = count

    # Get events per day
    end_date = datetime.utcnow()
    start_date = end_date - timedelta(days=days)
    for i in range(days):
        date = (start_date + timedelta(days=i)).strftime("%Y-%m-%d")
        count = int(get_redis().get(f"events:day:{date}") or 0)
        analytics_data["events_per_day"][date] = count

    # Get top users by event count
    for key in get_redis().scan_iter(match="users:*:events"):
        user_id = key.decode().split(":")[1]
        count = int(get_redis().get(key) or 0)
        analytics_data["top_users"].append({"user_id": user_id, "event_count": count})

    analytics_data["top_users"].sort(key=lambda x: x["event_count"], reverse=True)
    analytics_data["top_users"] = analytics_data["top_users"][:10]  # Top 10 users

    if format == "csv":
        import csv
        import io

        output = io.StringIO()
        writer = csv.writer(output)

        # Write headers
        writer.writerow(["Metric", "Value"])

        # Write summary metrics
        writer.writerow(["Total Events", analytics_data["total_events"]])
        writer.writerow(["Unique Users", analytics_data["unique_users"]])
        writer.writerow(["Unique Sessions", analytics_data["unique_sessions"]])
        writer.writerow([])

        # Write events by type
        writer.writerow(["Event Type", "Count"])
        for event_type, count in analytics_data["events_by_type"].items():
            writer.writerow([event_type, count])
        writer.writerow([])

        # Write daily breakdown
        writer.writerow(["Date", "Events"])
        for date, count in analytics_data["events_per_day"].items():
            writer.writerow([date, count])

        return {"data": output.getvalue(), "content_type": "text/csv"}

    # JSON format (default)
    return analytics_data
