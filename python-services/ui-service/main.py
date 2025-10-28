import os
from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
import httpx
from fastapi import WebSocket
from fastapi.responses import StreamingResponse, JSONResponse
import asyncio
import json

UI_PORT = int(os.getenv("UI_PORT", "8080"))
ANALYTICS_URL = f"http://analytics-service:{os.getenv('ANALYTICS_PORT', '8001')}"

app = FastAPI(title="UI Service")

app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")

@app.get("/health")
def health():
    return {"status": "ok"}

@app.get("/", response_class=HTMLResponse)
async def index(request: Request):
    async with httpx.AsyncClient() as client:
        try:
            r = await client.get(f"{ANALYTICS_URL}/metrics", timeout=2)
            metrics = r.json()
        except Exception:
            metrics = {"total": 0, "unique_customers": 0}
    return templates.TemplateResponse("index.html", {"request": request, "metrics": metrics})


@app.get("/api/metrics")
async def metrics_api():
    async with httpx.AsyncClient() as client:
        try:
            r = await client.get(f"{ANALYTICS_URL}/metrics", timeout=2)
            return JSONResponse(r.json())
        except Exception:
            return JSONResponse({"total": 0, "unique_customers": 0})


@app.get("/api/events/recent")
async def get_recent_events_api():
    async with httpx.AsyncClient() as client:
        try:
            r = await client.get(f"{ANALYTICS_URL}/events/recent", timeout=5)
            return JSONResponse(r.json())
        except Exception as e:
            return JSONResponse({"events": [], "error": str(e)})


@app.get("/sse")
async def sse():
    async def event_generator():
        async with httpx.AsyncClient() as client:
            while True:
                try:
                    r = await client.get(f"{ANALYTICS_URL}/metrics", timeout=2)
                    data = r.json()
                except Exception:
                    data = {"total": 0, "unique_customers": 0}
                yield f"data: {json.dumps(data)}\n\n"
                await asyncio.sleep(1)
    return StreamingResponse(event_generator(), media_type="text/event-stream")


@app.websocket("/ws")
async def ws(websocket: WebSocket):
    await websocket.accept()
    async with httpx.AsyncClient() as client:
        try:
            while True:
                try:
                    r = await client.get(f"{ANALYTICS_URL}/metrics", timeout=2)
                    data = r.json()
                except Exception:
                    data = {"total": 0, "unique_customers": 0}
                await websocket.send_json(data)
                await asyncio.sleep(1)
        except Exception:
            await websocket.close()
