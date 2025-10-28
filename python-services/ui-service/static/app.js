const totalEl = document.getElementById('total');
const uniqueEl = document.getElementById('unique');
let mode = 'polling';

function setMode(m){
  mode = m;
  if (mode === 'polling') startPolling();
  if (mode === 'sse') startSSE();
  if (mode === 'ws') startWS();
}

document.querySelectorAll('button[data-mode]').forEach(btn => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

async function fetchMetrics(){
  try{
    const res = await fetch('/metrics');
    const data = await res.json();
    totalEl.textContent = data.total;
    uniqueEl.textContent = data.unique_customers;
  }catch(e){ console.error(e); }
}

function startPolling(){
  if (window.__poller) clearInterval(window.__poller);
  window.__poller = setInterval(fetchMetrics, 1000);
}

function startSSE(){
  if (window.__poller) clearInterval(window.__poller);
  if (window.__evt) window.__evt.close();
  window.__evt = new EventSource('/sse');
  window.__evt.onmessage = (e)=>{
    const data = JSON.parse(e.data);
    totalEl.textContent = data.total;
    uniqueEl.textContent = data.unique_customers;
  };
}

function startWS(){
  if (window.__poller) clearInterval(window.__poller);
  if (window.__ws) window.__ws.close();
  window.__ws = new WebSocket(`ws://${location.host}/ws`);
  window.__ws.onmessage = (e)=>{
    const data = JSON.parse(e.data);
    totalEl.textContent = data.total;
    uniqueEl.textContent = data.unique_customers;
  };
}

startPolling();
