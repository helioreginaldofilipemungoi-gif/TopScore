const sb = window.supabase.createClient(CONFIG.url, CONFIG.key);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => Number(n || 0).toLocaleString('pt-PT', { maximumFractionDigits: 2 }) + ' MT';
const KIND = { red_card: 'Cartão vermelho', no_show: 'Falta de comparência', tech_sheet: 'Ficha técnica' };
const ICON = {
  menu: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>'
};

function liveMinute(m) {
  if (m.status !== 'live' || !m.started_at) return '';
  const mins = Math.max(1, Math.ceil((Date.now() - new Date(m.started_at).getTime()) / 60000));
  return mins + "'";
}
function scoreOf(m, events) {
  let h = 0, a = 0;
  for (const e of events) {
    if (e.match_id !== m.id || e.type !== 'goal' || e.cancelled) continue;
    if (e.team_id === m.home_team) h++; else if (e.team_id === m.away_team) a++;
  }
  return [h, a];
}
function fmtDate(d) {
  return d ? new Date(d).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
}
function badge(t) {
  if (!t) return '<span class="badge"></span>';
  if (t.logo_url) return `<span class="badge"><img src="${esc(t.logo_url)}" alt=""></span>`;
  return `<span class="badge">${esc((t.name || '?').trim().charAt(0).toUpperCase())}</span>`;
}
function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}
const byTime = (a, b) => (a.status === 'live' ? -1 : 0) - (b.status === 'live' ? -1 : 0)
  || new Date(a.kickoff || 0) - new Date(b.kickoff || 0);
