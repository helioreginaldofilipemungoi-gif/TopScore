const token = new URLSearchParams(location.search).get('t');
const O = { m: null, teams: [], players: [], events: [], err: '' };
const T = id => O.teams.find(t => t.id === id);
const P = id => O.players.find(p => p.id === id);

async function load() {
  if (!token) { O.err = 'Link inválido. Pede o link do jogo ao administrador.'; return draw(); }
  if (!O.m) {
    const r = await sb.rpc('organizer_match', { p_token: token });
    if (r.error || !r.data) { O.err = 'Link inválido ou revogado. Pede um novo ao administrador.'; return draw(); }
    O.id = r.data;
  }
  const [m, t, p, e] = await Promise.all([
    sb.from('matches').select('*').eq('id', O.id).single(),
    sb.from('teams').select('*'),
    sb.from('players').select('*'),
    sb.from('events').select('*').eq('match_id', O.id)
  ]);
  if (m.error) { O.err = 'Não foi possível carregar o jogo.'; return draw(); }
  O.err = '';
  O.m = m.data; O.teams = t.data || []; O.players = p.data || []; O.events = e.data || [];
  draw();
}

function playersOf(teamId) {
  const L = O.m.lineup?.[teamId === O.m.home_team ? 'home' : 'away'];
  const ids = L ? [...(L.starters || []), ...(L.subs || [])] : [];
  let ps = O.players.filter(p => p.team_id === teamId && p.role === 'jogador');
  if (ids.length) ps = ps.filter(p => ids.includes(p.id));
  return ps.sort((a, b) => (a.number ?? 999) - (b.number ?? 999));
}

function draw() {
  const app = $('#app');
  if (O.err) { app.innerHTML = `<div class="err">${esc(O.err)}</div>`; return; }
  const m = O.m; if (!m) return;
  const [h, a] = scoreOf(m, O.events);
  const live = m.status === 'live';
  const evs = O.events.slice().sort((x, y) => y.minute - x.minute || new Date(y.created_at) - new Date(x.created_at));
  app.innerHTML = `
    <div class="head"><div class="ko">${m.round ? 'Jornada ' + m.round : ''}${m.field ? ' · ' + esc(m.field) : ''}</div>
      <div class="big"><div class="n">${esc(T(m.home_team)?.name)}</div>
        <div><div class="sc">${h} - ${a}</div>${live ? `<span class="tag live">${liveMinute(m)}</span>` : m.status === 'finished' ? '<span class="tag fin">Fim</span>' : ''}</div>
        <div class="n">${esc(T(m.away_team)?.name)}</div></div></div>
    ${m.status === 'scheduled' ? '<button class="btn pri" style="width:100%;margin-top:16px" data-act="start">Começar jogo</button>' : ''}
    ${live ? `<div class="stack" style="margin-top:16px">
      <button class="btn pri" data-act="goal">Golo</button>
      <div class="grid2"><button class="btn" data-act="yellow"><i class="ic yellow"></i>Amarelo</button>
      <button class="btn" data-act="red"><i class="ic red"></i>Vermelho</button></div>
      <button class="btn bad" data-act="finish">Terminar jogo</button></div>` : ''}
    <div class="sec">Edição</div>
    ${evs.length ? evs.map(e => {
      const who = e.type === 'goal' && e.cancelled ? '<span class="x" style="text-decoration:line-through;color:var(--mut)">Golo anulado</span>'
        : `${esc(P(e.player_id)?.name || '—')}${e.assist_id ? `<small>Assistência: ${esc(P(e.assist_id)?.name)}</small>` : ''}`;
      return `<div class="row"><span><i class="ic ${e.type}"></i>${e.minute}' · ${esc(T(e.team_id)?.name)}<small style="margin-left:26px">${who}</small></span>
        ${e.type === 'goal' && !e.cancelled ? `<button class="btn bad sm" data-cancel="${e.id}">Anular</button>` : ''}</div>`;
    }).join('') : '<div class="empty">Sem eventos.</div>'}`;
}

/* ---------- ações ---------- */
async function call(fn, args, ok) {
  const r = await sb.rpc(fn, args);
  if (r.error) { toast(r.error.message.includes('não está a decorrer') ? 'O jogo não está a decorrer.' : 'Erro: ' + r.error.message); return false; }
  if (ok) toast(ok);
  await load();
  return true;
}

function eventDialog(type) {
  const m = O.m, dlg = $('#dlg');
  let team = null;
  const title = { goal: 'Golo', yellow: 'Cartão amarelo', red: 'Cartão vermelho' }[type];
  const opts = id => '<option value="">—</option>' + playersOf(id).map(p => `<option value="${p.id}">${esc((p.number ?? '') + ' ' + p.name)}</option>`).join('');
  dlg.innerHTML = `<h2 style="margin:0 0 12px">${title}</h2>
    <div class="seg" id="teamSeg">
      <button type="button" aria-pressed="false" data-team="${m.home_team}">${esc(T(m.home_team)?.name)}</button>
      <button type="button" aria-pressed="false" data-team="${m.away_team}">${esc(T(m.away_team)?.name)}</button></div>
    <div id="more" hidden>
      <label class="lbl" for="pl">${type === 'goal' ? 'Marcador' : 'Jogador'}</label><select class="in" id="pl"></select>
      ${type === 'goal' ? '<label class="lbl" for="as">Assistência (opcional)</label><select class="in" id="as"></select>' : ''}
    </div>
    <div class="grid2" style="margin-top:16px"><button class="btn" type="button" id="cx">Cancelar</button><button class="btn pri" type="button" id="ok" disabled>Registar</button></div>`;
  dlg.showModal();
  $('#teamSeg', dlg).addEventListener('click', e => {
    const b = e.target.closest('[data-team]'); if (!b) return;
    team = b.dataset.team;
    $$('#teamSeg button', dlg).forEach(x => x.setAttribute('aria-pressed', x === b));
    $('#more', dlg).hidden = false;
    $('#pl', dlg).innerHTML = opts(team);
    if (type === 'goal') $('#as', dlg).innerHTML = opts(team);
    $('#ok', dlg).disabled = false;
  });
  $('#cx', dlg).onclick = () => dlg.close();
  $('#ok', dlg).onclick = async () => {
    const pl = $('#pl', dlg).value || null, as = type === 'goal' ? ($('#as', dlg).value || null) : null;
    if (pl && as && pl === as) return toast('Marcador e assistência não podem ser o mesmo jogador.');
    $('#ok', dlg).disabled = true;
    const ok = await call('organizer_add_event', { p_token: token, p_type: type, p_team: team, p_player: pl, p_assist: as }, title + ' registado');
    if (ok) dlg.close(); else $('#ok', dlg).disabled = false;
  };
}

$('#app').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.act === 'start') return call('organizer_start', { p_token: token }, 'Jogo iniciado');
  if (b.dataset.act === 'finish') return confirm('Terminar o jogo?') && call('organizer_finish', { p_token: token }, 'Jogo terminado');
  if (['goal', 'yellow', 'red'].includes(b.dataset.act)) return eventDialog(b.dataset.act);
  if (b.dataset.cancel && confirm('Anular este golo? O marcador e a assistência deixam de contar.'))
    return call('organizer_cancel_goal', { p_token: token, p_event: b.dataset.cancel }, 'Golo anulado');
});

sb.channel('org')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => O.id && load())
  .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, () => O.id && load())
  .subscribe();
setInterval(() => { if (O.m?.status === 'live') draw(); }, 20000);
setInterval(() => O.id && load(), 60000);
load();
