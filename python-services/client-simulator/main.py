import asyncio
import os
import random
import httpx

PRODUCER_URL = f"http://localhost:{os.getenv('PRODUCER_PORT', '8000')}"

EVENT_TYPES = ["purchase", "login", "logout", "refund"]

async def send_event(client: httpx.AsyncClient):
    payload = {
        "event_type": random.choice(EVENT_TYPES),
        "customer_id": f"cust-{random.randint(1, 1000)}",
        "amount": round(random.uniform(-5, 100), 2),
        "transport": random.choice(["kafka", "rabbitmq"]),
    }
    try:
        r = await client.post(f"{PRODUCER_URL}/produce", json=payload, timeout=5)
        return r.json()
    except Exception as e:
        return {"error": str(e)}

async def main(rate_per_sec: int = 5, duration_sec: int = 60):
    async with httpx.AsyncClient() as client:
        tasks = []
        for t in range(duration_sec * rate_per_sec):
            tasks.append(asyncio.create_task(send_event(client)))
            await asyncio.sleep(1 / rate_per_sec)
        results = await asyncio.gather(*tasks, return_exceptions=True)
        print({"sent": len(results)})

if __name__ == "__main__":
    asyncio.run(main())
