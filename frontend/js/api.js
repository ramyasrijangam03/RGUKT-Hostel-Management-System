const store = {
  get token() { return localStorage.getItem('token'); },
  get user() { try { return JSON.parse(localStorage.getItem('user')); } catch { return null; } }
};
function logout() { localStorage.clear(); location.href = 'login.html'; }
async function api(path, { method = 'GET', body } = {}) {
  if (location.protocol === 'file:') {
    throw new Error('Open the portal at http://localhost:3000 instead of opening this HTML file directly. Start the backend server first.');
  }
  let res;
  try {
    res = await fetch('/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(store.token ? { Authorization: 'Bearer ' + store.token } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new Error('Cannot reach the portal server. Start the backend and open this site at http://localhost:3000.');
  }
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json'))
    throw new Error('The portal API did not return JSON. Start the backend and open the portal at http://localhost:3000.');
  let data;
  try { data = await res.json(); }
  catch { throw new Error('The portal API returned an invalid response. Check the backend server logs and try again.'); }
  if (res.status === 401 && store.token) logout();
  if (!res.ok) throw new Error(data.error || `Request failed (HTTP ${res.status})`);
  return data;
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = d => d ? new Date(String(d).replace(' ', 'T')).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
const badge = s => `<span class="badge ${esc(String(s).toLowerCase().replace(/\s/g, '-'))}">${esc(s)}</span>`;
const CAMPUSES = ['RGUKT Nuzvid', 'RGUKT RK Valley', 'RGUKT Srikakulam', 'RGUKT Ongole'];
const YEARS = ['PUC-1', 'PUC-2', 'ENG-1', 'ENG-2', 'ENG-3', 'ENG-4'];
const opts = list => list.map(x => `<option>${esc(x)}</option>`).join('');
function show(el, text, ok = false) { el.className = 'msg ' + (ok ? 'ok' : 'err'); el.textContent = text; }
