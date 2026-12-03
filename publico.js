const S = { teams: [], players: [], matches: [], events: [], fines: [], regs: [],
  view: 'home', matchId: null, tab: 'eventos', q: '', err: '' };
const T = id => S.teams.find(t => t.id === id);
const P = id => S.players.find(p => p.id === id);
const tn = id => T(id)?.name || '—';

async function load() {
  const names = ['teams', 'players', 'matches', 'events', 'fines', 'registrations'];
  const res = await Promise.all(names.map(n => sb.from(n).select('*')));
  if (res.some(r => r.error)) {
    S.err = 'Não foi possível carregar os dados. Tenta novamente.';
  } else {
    S.err = '';
    [S.teams, S.players, S.matches, S.events, S.fines, S.regs] = res.map(r => r.data || []);
  }
  draw();
}

/* ---------- navegação ---------- */
function go(view, extra = {}) {
  Object.assign(S, { view }, extra);
  closeDrawer();
  draw();
  window.scrollTo(0, 0);
}
function openDrawer() { $('#drawer').hidden = false; $('#scrim').hidden = false; }
function closeDrawer() { $('#drawer').hidden = true; $('#scrim').hidden = true; }

function chrome() {
  const sub = S.view !== 'home';
  const b = $('#btnLeft');
  b.innerHTML = sub ? ICON.back : ICON.menu;
  b.setAttribute('aria-label', sub ? 'Voltar' : 'Menu');
  $('#searchWrap').hidden = sub;
  $('#title').textContent = { home: 'Copa Albasine', match: 'Jogo', teams: 'Equipas e jogadores', disc: 'Situação Disciplinar' }[S.view];
  $$('#drawer [data-go]').forEach(x => x.classList.toggle('on', x.dataset.go === S.view));
}

/* ---------- vistas ---------- */
function matchCard(m) {
  const [h, a] = scoreOf(m, S.events);
  const mid = m.status === 'scheduled'
    ? `<span class="ko">${esc(fmtDate(m.kickoff)) || '—'}</span>`
    : `<b class="sc">${h} - ${a}</b>` + (m.status === 'live'
      ? `<span class="tag live">${liveMinute(m)}</span>` : '<span class="tag fin">Fim</span>');
  return `<button class="card match" data-match="${m.id}">
    <span class="t">${badge(T(m.home_team))}<span>${esc(tn(m.home_team))}</span></span>
    <span class="mid">${mid}</span>
    <span class="t r"><span>${esc(tn(m.away_team))}</span>${badge(T(m.away_team))}</span>
  </button>`;
}

function drawHome() {
  const q = S.q.trim().toLowerCase();
  const ms = S.matches.filter(m => !q
    || tn(m.home_team).toLowerCase().includes(q) || tn(m.away_team).toLowerCase().includes(q));
  if (!ms.length) return '<div class="empty">Ainda não há jogos.</div>';
  const rounds = [...new Set(ms.map(m => m.round ?? 0))].sort((a, b) => b - a);
  return rounds.map(r => `<section><h2 class="rnd">${r ? 'Jornada ' + r : 'Sem jornada'}</h2>`
    + ms.filter(m => (m.round ?? 0) === r).sort(byTime).map(matchCard).join('') + '</section>').join('');
}

function evRow(m, e) {
  const home = e.team_id === m.home_team;
  let body;
  if (e.type === 'goal' && e.cancelled) {
    body = '<span class="x"><i class="ic goal"></i>Golo anulado</span>';
  } else if (e.type === 'goal') {
    body = `<i class="ic goal"></i>${esc(P(e.player_id)?.name || 'Golo')}`
      + (e.assist_id ? `<span class="sub">Assistência: ${esc(P(e.assist_id)?.name)}</span>` : '');
  } else {
    body = `<i class="ic ${e.type}"></i>${esc(P(e.player_id)?.name || (e.type === 'red' ? 'Cartão vermelho' : 'Cartão amarelo'))}`;
  }
  const cell = `<div class="${home ? 'home' : ''}">${body}</div>`;
  return `<div class="ev">${home ? cell : '<div></div>'}<div class="m">${e.minute}'</div>${home ? '<div></div>' : cell}</div>`;
}

function standings(cat) {
  const ts = S.teams.filter(t => (t.category || '') === (cat || ''));
  const rows = Object.fromEntries(ts.map(t => [t.id, { t, j: 0, v: 0, e: 0, d: 0, gm: 0, gs: 0 }]));
  for (const m of S.matches.filter(x => x.status === 'finished')) {
    const a = rows[m.home_team], b = rows[m.away_team];
    if (!a || !b) continue;
    const [h, g] = scoreOf(m, S.events);
    a.j++; b.j++; a.gm += h; a.gs += g; b.gm += g; b.gs += h;
    if (h > g) { a.v++; b.d++; } else if (h < g) { b.v++; a.d++; } else { a.e++; b.e++; }
  }
  return Object.values(rows).map(r => ({ ...r, pts: r.v * 3 + r.e, dg: r.gm - r.gs }))
    .sort((x, y) => y.pts - x.pts || y.dg - x.dg || y.gm - x.gm);
}

function tabLineup(m) {
  const L = m.lineup || {};
  const side = k => {
    const l = L[k] || {};
    return { st: (l.starters || []).map(P).filter(Boolean), su: (l.subs || []).map(P).filter(Boolean), co: P(l.coach) };
  };
  const H = side('home'), A = side('away');
  if (!H.st.length && !A.st.length) return '<div class="empty">Formações ainda não disponíveis.</div>';
  const li = p => `<li><b>${esc(p.number ?? '')}</b><span>${esc(p.name)}</span></li>`;
  const extra = (s, name) => `<div class="sec">${esc(name)}</div>`
    + (s.co ? `<div class="row"><span>Treinador</span><span class="v">${esc(s.co.name)}</span></div>` : '')
    + (s.su.length ? `<div class="row"><span>Suplentes</span><span class="v" style="white-space:normal;text-align:right">${s.su.map(p => esc((p.number ?? '') + ' ' + p.name)).join(', ')}</span></div>` : '');
  return `<div class="pitch"><div class="h"><span>${esc(tn(m.home_team))}</span><span>${esc(tn(m.away_team))}</span></div>
    <ul>${H.st.map(li).join('')}</ul><ul>${A.st.map(li).join('')}</ul></div>`
    + extra(H, tn(m.home_team)) + extra(A, tn(m.away_team));
}

function tabTable(m) {
  const cat = T(m.home_team)?.category;
  const rows = standings(cat);
  if (!rows.length) return '<div class="empty">Sem dados.</div>';
  return `<table><thead><tr><th>#</th><th>Equipa</th><th>J</th><th>V</th><th>E</th><th>D</th><th>DG</th><th>Pts</th></tr></thead><tbody>`
    + rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.t.name)}</td><td>${r.j}</td><td>${r.v}</td><td>${r.e}</td><td>${r.d}</td><td>${r.dg}</td><td><b>${r.pts}</b></td></tr>`).join('')
    + '</tbody></table>';
}

function tabRounds(m) {
  const ms = S.matches.filter(x => [m.home_team, m.away_team].some(id => id === x.home_team || id === x.away_team))
    .sort((a, b) => (a.round ?? 0) - (b.round ?? 0));
  return ms.map(x => `<h2 class="rnd">${x.round ? 'Jornada ' + x.round : 'Jogo'}</h2>` + matchCard(x)).join('');
}

function drawMatch() {
  const m = S.matches.find(x => x.id === S.matchId);
  if (!m) return '<div class="empty">Jogo não encontrado.</div>';
  const [h, a] = scoreOf(m, S.events);
  const st = m.status === 'live' ? `<span class="tag live">${liveMinute(m)}</span>`
    : m.status === 'finished' ? '<span class="tag fin">Fim</span>' : `<span class="ko">${esc(fmtDate(m.kickoff))}</span>`;
  const tabs = [['eventos', 'Eventos'], ['formacoes', 'Formações'], ['tabela', 'Classificação'], ['jornadas', 'Jornadas']];
  let body = '';
  if (S.tab === 'eventos') {
    const ev = S.events.filter(e => e.match_id === m.id)
      .sort((x, y) => y.minute - x.minute || new Date(y.created_at) - new Date(x.created_at));
    body = ev.length ? ev.map(e => evRow(m, e)).join('') : '<div class="empty">Sem eventos.</div>';
  } else if (S.tab === 'formacoes') body = tabLineup(m);
  else if (S.tab === 'tabela') body = tabTable(m);
  else body = tabRounds(m);
  return `<div class="head"><div class="big">
      <div class="n">${esc(tn(m.home_team))}</div>
      <div><div class="sc">${m.status === 'scheduled' ? '–' : h + ' - ' + a}</div>${st}</div>
      <div class="n">${esc(tn(m.away_team))}</div></div>
      <div class="ko" style="margin-top:6px">${m.round ? 'Jornada ' + m.round : ''}${m.field ? ' · ' + esc(m.field) : ''}</div></div>
    <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${S.tab === k}" data-tab="${k}">${l}</button>`).join('')}</div>${body}`;
}

function drawTeams() {
  if (!S.teams.length) return '<div class="empty">Ainda não há equipas.</div>';
  return S.teams.slice().sort((a, b) => a.name.localeCompare(b.name)).map(t => {
    const ps = S.players.filter(p => p.team_id === t.id)
      .sort((a, b) => (a.role === 'treinador' ? -1 : 0) - (b.role === 'treinador' ? -1 : 0) || (a.number ?? 999) - (b.number ?? 999));
    return `<details class="card"><summary><span style="display:flex;gap:10px;align-items:center">${badge(t)}${esc(t.name)}</span></summary>
      <div class="in-body">${ps.length ? ps.map(p => `<div class="row"><span>${esc(p.name)}${p.role === 'treinador' ? '<small>Treinador</small>' : ''}</span><span class="v">${esc(p.number ?? '')}</span></div>`).join('') : '<div class="empty">Sem jogadores.</div>'}</div></details>`;
  }).join('');
}

function drawDisc() {
  const ind = S.fines.filter(f => f.player_id), col = S.fines.filter(f => !f.player_id);
  const line = (title, sub, f) => `<div class="row"><span>${esc(title)}<small>${esc(sub)}</small></span><span class="v ${f.amount - f.paid > 0 ? 'bad' : ''}">${money(f.amount)}${f.paid ? `<small>Em falta: ${money(f.amount - f.paid)}</small>` : ''}</span></div>`;
  const sec = (key, title, html, count) => `<details class="card" ${S.open?.[key] ? 'open' : ''} data-key="${key}"><summary>${title}<span class="pill">${count}</span></summary><div class="in-body">${html || '<div class="empty">Sem registos.</div>'}</div></details>`;
  const indH = ind.map(f => line(P(f.player_id)?.name || '—', `${tn(f.team_id)} · ${KIND[f.kind]}`, f)).join('');
  const colH = col.map(f => line(tn(f.team_id), KIND[f.kind], f)).join('');
  const regH = S.regs.map(r => `<div class="row"><span>${esc(tn(r.team_id))}<small>Inscrição: ${money(r.fee)} · Pago: ${money(r.paid)}</small></span><span class="v ${r.fee - r.paid > 0 ? 'bad' : ''}">${money(r.fee - r.paid)}</span></div>`).join('');
  const owe = S.teams.map(t => {
    const r = S.regs.find(x => x.team_id === t.id);
    const f = S.fines.filter(x => x.team_id === t.id).reduce((s, x) => s + (x.amount - x.paid), 0);
    return { t, total: (r ? r.fee - r.paid : 0) + f };
  }).filter(x => x.total > 0).sort((a, b) => b.total - a.total);
  const oweH = owe.map(x => `<div class="row"><span>${esc(x.t.name)}</span><span class="v bad">${money(x.total)}</span></div>`).join('');
  return `<div class="rnd">Copa Albasine</div>`
    + sec('ind', 'Multas individuais', indH, ind.length)
    + sec('col', 'Multas coletivas', colH, col.length)
    + sec('reg', 'Inscrições', regH, S.regs.length)
    + sec('owe', 'Valor a pagar', oweH, owe.length);
}

function draw() {
  chrome();
  const c = $('#content');
  if (S.err) { c.innerHTML = `<div class="err">${esc(S.err)}</div>`; return; }
  c.innerHTML = { home: drawHome, match: drawMatch, teams: drawTeams, disc: drawDisc }[S.view]();
}

/* ---------- eventos ---------- */
$('#btnLeft').addEventListener('click', () => (S.view === 'home' ? openDrawer() : go('home')));
$('#scrim').addEventListener('click', closeDrawer);
$('#drawer').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
$('#q').addEventListener('input', e => { S.q = e.target.value; draw(); });
$('#content').addEventListener('click', e => {
  const m = e.target.closest('[data-match]');
  if (m) return go('match', { matchId: m.dataset.match, tab: 'eventos' });
  const t = e.target.closest('[data-tab]');
  if (t) { S.tab = t.dataset.tab; draw(); }
});
$('#content').addEventListener('toggle', e => {
  const d = e.target; if (d.dataset?.key) { S.open = S.open || {}; S.open[d.dataset.key] = d.open; }
}, true);

/* ---------- tempo real ---------- */
let t0;
const refresh = () => { clearTimeout(t0); t0 = setTimeout(load, 250); };
sb.channel('publico')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, refresh)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, refresh)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'fines' }, refresh)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'registrations' }, refresh)
  .subscribe();
setInterval(() => { if (S.matches.some(m => m.status === 'live')) draw(); }, 20000); // atualiza o minuto
setInterval(load, 60000);                                                          // rede de segurança
load();
