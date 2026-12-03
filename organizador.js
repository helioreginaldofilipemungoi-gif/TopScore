const token = new URLSearchParams(location.search).get('t');
const O = { m: null, id: null, teams: [], players: [], events: [], err: '' };
const T = id => O.teams.find(t => t.id === id);
const P = id => O.players.find(p => p.id === id);

/* ---------- avisos de erro que ficam no ecrã ---------- */
function fail(msg) {
  let b = $('#banner');
  if (!b) {
    b = document.createElement('div');
    b.id = 'banner';
    b.style.cssText = 'position:sticky;top:56px;z-index:9;margin:8px 16px;padding:12px 14px;border-radius:12px;background:#3a1a1a;border:1px solid #6b2a2a;color:#ffb3b3;font-size:14px';
    $('header').after(b);
  }
  b.innerHTML = `${esc(msg)} <button class="btn sm" style="margin-left:8px" data-closebanner>Fechar</button>`;
}
document.addEventListener('click', e => { if (e.target.dataset?.closebanner !== undefined) $('#banner')?.remove(); });

function friendly(e) {
  const m = e.message || '';
  if (e.code === 'PGRST202') return 'A base de dados ainda não tem esta função. O administrador tem de executar o ficheiro organizador.sql no Supabase.';
  if (m.includes('não está a decorrer')) return 'O jogo não está a decorrer. Toca em "Começar jogo" primeiro.';
  if (m.includes('link inválido')) return 'Link inválido ou revogado. Pede um novo ao administrador.';
  return 'Erro: ' + m + (e.code ? ' (' + e.code + ')' : '') + (e.hint ? ' — ' + e.hint : '');
}

/* ---------- dados ---------- */
async function load() {
  if (!token) { O.err = 'Link inválido. Pede o link do jogo ao administrador.'; return draw(); }
  if (!O.id) {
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

const side = teamId => (teamId === O.m.home_team ? 'home' : 'away');
function lineupIds(teamId) {
  const l = O.m.lineup?.[side(teamId)] || {};
  return [...(l.starters || []), ...(l.subs || [])];
}
// jogadores disponíveis para eventos: os do onze/suplentes, se já definidos; senão todos
function playersOf(teamId, keep) {
  const ids = lineupIds(teamId);
  let ps = O.players.filter(p => p.team_id === teamId && p.role === 'jogador');
  if (ids.length) ps = ps.filter(p => ids.includes(p.id) || p.id === keep);
  return ps.sort((a, b) => (a.number ?? 999) - (b.number ?? 999));
}
const optList = (teamId, sel) => '<option value="">—</option>'
  + playersOf(teamId, sel).map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc((p.number ?? '') + ' ' + p.name)}</option>`).join('');

/* ---------- ecrã ---------- */
function draw() {
  const app = $('#app');
  if (O.err) { app.innerHTML = `<div class="err">${esc(O.err)}</div>`; return; }
  const m = O.m; if (!m) return;
  const [h, a] = scoreOf(m, O.events);
  const live = m.status === 'live', fin = m.status === 'finished';
  const count = k => (m.lineup?.[k]?.starters || []).length;
  const evs = O.events.slice().sort((x, y) => y.minute - x.minute || new Date(y.created_at) - new Date(x.created_at));
  app.innerHTML = `
    <div class="head"><div class="ko">${m.round ? 'Jornada ' + m.round : ''}${m.field ? ' · ' + esc(m.field) : ''}</div>
      <div class="big"><div class="n">${esc(T(m.home_team)?.name)}</div>
        <div><div class="sc">${h} - ${a}</div>${live ? `<span class="tag live">${liveMinute(m)}</span>` : fin ? '<span class="tag fin">Fim</span>' : ''}</div>
        <div class="n">${esc(T(m.away_team)?.name)}</div></div></div>
    ${fin ? '' : `<button class="btn" style="width:100%;margin-top:12px" data-act="lineup">Onze inicial · ${count('home')} / ${count('away')} titulares</button>`}
    ${m.status === 'scheduled' ? '<button class="btn pri" style="width:100%;margin-top:8px" data-act="start">Começar jogo</button>' : ''}
    ${live ? `<div class="stack" style="margin-top:8px">
      <button class="btn pri" data-act="goal">Golo</button>
      <div class="grid2"><button class="btn" data-act="yellow"><i class="ic yellow"></i>Amarelo</button>
      <button class="btn" data-act="red"><i class="ic red"></i>Vermelho</button></div>
      <button class="btn bad" data-act="finish">Terminar jogo</button></div>` : ''}
    <div class="sec">Edição</div>
    ${evs.length ? evs.map(e => {
      const who = e.type === 'goal' && e.cancelled
        ? '<span style="text-decoration:line-through;color:var(--mut)">Golo anulado</span>'
        : `${esc(P(e.player_id)?.name || '—')}${e.assist_id ? `<small>Assistência: ${esc(P(e.assist_id)?.name)}</small>` : ''}`;
      const btns = e.cancelled ? '' : `<button class="btn sm" data-edit="${e.id}">Editar</button>`
        + (e.type === 'goal' ? `<button class="btn bad sm" data-cancel="${e.id}">Anular</button>` : `<button class="btn bad sm" data-del="${e.id}">Apagar</button>`);
      return `<div class="row"><span><i class="ic ${e.type}"></i>${e.minute}' · ${esc(T(e.team_id)?.name)}<small style="margin-left:26px">${who}</small></span>
        <span style="display:flex;gap:6px;align-items:center">${btns}</span></div>`;
    }).join('') : '<div class="empty">Sem eventos.</div>'}`;
}

/* ---------- ações ---------- */
async function call(fn, args, ok) {
  const r = await sb.rpc(fn, args);
  if (r.error) { fail(friendly(r.error)); return false; }
  $('#banner')?.remove();
  if (ok) toast(ok);
  await load();
  return true;
}
const resetDlg = dlg => { dlg.onclick = null; dlg.onchange = null; return dlg; };

function eventDialog(type) {
  const m = O.m, dlg = resetDlg($('#dlg'));
  let team = null;
  const title = { goal: 'Golo', yellow: 'Cartão amarelo', red: 'Cartão vermelho' }[type];
  dlg.innerHTML = `<h2 style="margin:0 0 12px">${title}</h2>
    <div class="seg" id="teamSeg">
      <button type="button" aria-pressed="false" data-team="${m.home_team}">${esc(T(m.home_team)?.name)}</button>
      <button type="button" aria-pressed="false" data-team="${m.away_team}">${esc(T(m.away_team)?.name)}</button></div>
    <div id="more" hidden>
      <label class="lbl" for="pl">${type === 'goal' ? 'Marcador' : 'Jogador'}</label><select class="in" id="pl"></select>
      ${type === 'goal' ? '<label class="lbl" for="as">Assistência (opcional)</label><select class="in" id="as"></select>' : ''}
      <p class="ko" id="noPl" hidden style="margin:8px 0 0">Esta equipa não tem jogadores. Define o onze inicial e adiciona-os lá.</p>
    </div>
    <div class="grid2" style="margin-top:16px"><button class="btn" type="button" id="cx">Cancelar</button><button class="btn pri" type="button" id="ok" disabled>Registar</button></div>`;
  dlg.showModal();
  $('#teamSeg', dlg).addEventListener('click', e => {
    const b = e.target.closest('[data-team]'); if (!b) return;
    team = b.dataset.team;
    $$('#teamSeg button', dlg).forEach(x => x.setAttribute('aria-pressed', x === b));
    $('#more', dlg).hidden = false;
    $('#pl', dlg).innerHTML = optList(team);
    if (type === 'goal') $('#as', dlg).innerHTML = optList(team);
    $('#noPl', dlg).hidden = playersOf(team).length > 0;
    $('#ok', dlg).disabled = false;
  });
  $('#cx', dlg).onclick = () => dlg.close();
  $('#ok', dlg).onclick = async () => {
    const pl = $('#pl', dlg).value || null, as = type === 'goal' ? ($('#as', dlg).value || null) : null;
    if (pl && as && pl === as) return toast('Marcador e assistência não podem ser o mesmo jogador.');
    $('#ok', dlg).disabled = true;
    const ok = await call('organizer_add_event', { p_token: token, p_type: type, p_team: team, p_player: pl, p_assist: as }, title + ' registado');
    if (ok) dlg.close(); else { $('#ok', dlg).disabled = false; dlg.close(); }
  };
}

function editDialog(id) {
  const e = O.events.find(x => x.id === id), dlg = resetDlg($('#dlg'));
  dlg.innerHTML = `<h2 style="margin:0">Editar ${e.type === 'goal' ? 'golo' : 'cartão'}</h2><p class="ko" style="margin:4px 0 0">${esc(T(e.team_id)?.name)}</p>
    <label class="lbl" for="ep">${e.type === 'goal' ? 'Marcador' : 'Jogador'}</label><select class="in" id="ep">${optList(e.team_id, e.player_id)}</select>
    ${e.type === 'goal' ? `<label class="lbl" for="ea">Assistência</label><select class="in" id="ea">${optList(e.team_id, e.assist_id)}</select>` : ''}
    <label class="lbl" for="em">Minuto</label><input class="in" id="em" type="number" min="1" value="${e.minute}">
    <div class="grid2" style="margin-top:16px"><button class="btn" type="button" id="cx">Cancelar</button><button class="btn pri" type="button" id="ok">Guardar</button></div>`;
  dlg.showModal();
  $('#cx', dlg).onclick = () => dlg.close();
  $('#ok', dlg).onclick = async () => {
    const pl = $('#ep', dlg).value || null, as = e.type === 'goal' ? ($('#ea', dlg).value || null) : null;
    if (pl && as && pl === as) return toast('Marcador e assistência não podem ser o mesmo jogador.');
    await call('organizer_edit_event', { p_token: token, p_event: id, p_player: pl, p_assist: as, p_minute: +$('#em', dlg).value || null }, 'Guardado');
    dlg.close();
  };
}

function lineupDialog() {
  const m = O.m, dlg = resetDlg($('#dlg'));
  const cur = k => { const l = m.lineup?.[k] || {}; return { st: new Set(l.starters || []), su: new Set(l.subs || []), coach: l.coach || null }; };
  const L = { home: cur('home'), away: cur('away') };
  const sides = [['home', m.home_team], ['away', m.away_team]];
  const render = () => {
    dlg.innerHTML = `<h2 style="margin:0">Onze inicial</h2>
      <p class="ko" style="margin:4px 0 0">Até 11 titulares e 7 suplentes por equipa.</p>
      <div style="max-height:62vh;overflow:auto">${sides.map(([k, tid]) => {
        const ps = O.players.filter(p => p.team_id === tid && p.role === 'jogador').sort((a, b) => (a.number ?? 999) - (b.number ?? 999));
        return `<div class="sec">${esc(T(tid)?.name)} <span class="pill" data-count="${k}">${L[k].st.size}/11 · ${L[k].su.size}/7</span></div>
          ${ps.map(p => `<div class="row"><span>${esc(p.number ?? '')} ${esc(p.name)}</span>
            <select class="in" style="width:130px;min-height:38px" data-lp="${k}:${p.id}"><option value="">—</option>
              <option value="S" ${L[k].st.has(p.id) ? 'selected' : ''}>Titular</option>
              <option value="U" ${L[k].su.has(p.id) ? 'selected' : ''}>Suplente</option></select></div>`).join('')
          || '<div class="ko" style="padding:8px 0">Ainda sem jogadores. Adiciona-os abaixo.</div>'}
          <div class="grid2" style="margin-top:8px"><input class="in" placeholder="Nome" data-pn="${k}" aria-label="Nome do jogador">
            <input class="in" type="number" min="0" placeholder="Nº" data-pu="${k}" aria-label="Número"></div>
          <button type="button" class="btn sm" style="margin-top:6px;width:100%" data-addp="${k}">Adicionar jogador</button>`;
      }).join('')}</div>
      <div class="grid2" style="margin-top:12px"><button class="btn" type="button" data-cx>Cancelar</button><button class="btn pri" type="button" data-save>Guardar</button></div>`;
  };
  render();
  dlg.showModal();
  dlg.onchange = e => {
    const s = e.target.dataset?.lp; if (!s) return;
    const [k, id] = s.split(':'), v = e.target.value;
    const prev = L[k].st.has(id) ? 'S' : L[k].su.has(id) ? 'U' : '';
    L[k].st.delete(id); L[k].su.delete(id);
    if (v === 'S' && L[k].st.size >= 11) { toast('Máximo de 11 titulares.'); e.target.value = prev; if (prev === 'S') L[k].st.add(id); if (prev === 'U') L[k].su.add(id); return; }
    if (v === 'U' && L[k].su.size >= 7) { toast('Máximo de 7 suplentes.'); e.target.value = prev; if (prev === 'S') L[k].st.add(id); if (prev === 'U') L[k].su.add(id); return; }
    if (v === 'S') L[k].st.add(id); else if (v === 'U') L[k].su.add(id);
    const pill = $(`[data-count="${k}"]`, dlg); if (pill) pill.textContent = `${L[k].st.size}/11 · ${L[k].su.size}/7`;
  };
  dlg.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.cx !== undefined) return dlg.close();
    if (b.dataset.addp) {
      const k = b.dataset.addp, name = $(`[data-pn="${k}"]`, dlg).value.trim(), num = $(`[data-pu="${k}"]`, dlg).value;
      if (name.length < 2) return toast('Escreve o nome do jogador.');
      const tid = k === 'home' ? m.home_team : m.away_team;
      const r = await sb.rpc('organizer_add_player', { p_token: token, p_team: tid, p_name: name, p_number: num === '' ? null : +num });
      if (r.error) return fail(friendly(r.error));
      await load();
      return render();
    }
    if (b.dataset.save !== undefined) {
      const out = {};
      for (const [k] of sides) out[k] = { starters: [...L[k].st], subs: [...L[k].su], coach: L[k].coach };
      if (await call('organizer_set_lineup', { p_token: token, p_lineup: out }, 'Onze inicial guardado')) dlg.close();
      else dlg.close();
    }
  };
}

$('#app').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.act === 'start') return call('organizer_start', { p_token: token }, 'Jogo iniciado');
  if (d.act === 'finish') return confirm('Terminar o jogo?') && call('organizer_finish', { p_token: token }, 'Jogo terminado');
  if (d.act === 'lineup') return lineupDialog();
  if (['goal', 'yellow', 'red'].includes(d.act)) return eventDialog(d.act);
  if (d.edit) return editDialog(d.edit);
  if (d.cancel && confirm('Anular este golo? O marcador e a assistência deixam de contar.'))
    return call('organizer_cancel_goal', { p_token: token, p_event: d.cancel }, 'Golo anulado');
  if (d.del && confirm('Apagar este cartão?'))
    return call('organizer_delete_event', { p_token: token, p_event: d.del }, 'Cartão apagado');
});

sb.channel('org')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => O.id && load())
  .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, () => O.id && load())
  .subscribe();
setInterval(() => { if (O.m?.status === 'live') draw(); }, 20000);
setInterval(() => O.id && load(), 60000);
load();
