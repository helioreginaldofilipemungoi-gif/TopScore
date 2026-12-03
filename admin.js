const A = { session: null, tab: 'jogos', teams: [], players: [], matches: [], tokens: [], events: [], fines: [], regs: [], loginErr: '', finePick: '' };
const T = id => A.teams.find(t => t.id === id);
const P = id => A.players.find(p => p.id === id);
const tn = id => T(id)?.name || '—';
const TABS = [['jogos', 'Jogos'], ['equipas', 'Equipas'], ['jogadores', 'Jogadores'], ['multas', 'Multas'], ['inscricoes', 'Inscrições']];

/* ---------- bloqueio visual de tentativas (a proteção real é do servidor) ---------- */
const LK = 'ca_login';
const lock = () => { try { return JSON.parse(localStorage.getItem(LK) || '{}'); } catch { return {}; } };
const setLock = v => { try { localStorage.setItem(LK, JSON.stringify(v)); } catch { /* ignora */ } };
const lockedMin = () => { const l = lock(); return l.until && l.until > Date.now() ? Math.ceil((l.until - Date.now()) / 60000) : 0; };

/* ---------- dados ---------- */
async function load() {
  const names = ['teams', 'players', 'matches', 'match_tokens', 'events', 'fines', 'registrations'];
  const res = await Promise.all(names.map(n => sb.from(n).select('*')));
  const bad = res.find(r => r.error);
  if (bad) { toast('Erro a carregar: ' + bad.error.message); }
  [A.teams, A.players, A.matches, A.tokens, A.events, A.fines, A.regs] = res.map(r => r.data || []);
  draw();
}
async function run(promise, ok) {
  const r = await promise;
  if (r.error) { toast('Erro: ' + r.error.message); return null; }
  if (ok) toast(ok);
  await load();
  return r;
}
const linkOf = mid => {
  const t = A.tokens.find(x => x.match_id === mid)?.token;
  return t ? new URL('organizador.html?t=' + t, location.href).href : '';
};

/* ---------- ecrãs ---------- */
function drawLogin() {
  const mins = lockedMin();
  return `<div class="wrap" style="padding-top:24px">
    <div class="logo" style="display:grid;place-items:center;font-weight:800;font-size:32px;color:var(--acc)">CA</div>
    <h1 style="text-align:center;margin:0 0 4px">${esc(CONFIG.nome)}</h1>
    <p class="ko" style="text-align:center;margin:0 0 20px">Administrador</p>
    <form id="login" class="stack">
      <label class="lbl" for="em">Email</label><input class="in" id="em" type="email" autocomplete="username" required>
      <label class="lbl" for="pw">Palavra-passe</label><input class="in" id="pw" type="password" autocomplete="current-password" required>
      ${A.loginErr ? `<div class="err" style="padding:4px 0">${esc(A.loginErr)}</div>` : ''}
      ${mins ? `<div class="err" style="padding:4px 0">Demasiadas tentativas. Tenta daqui a ${mins} min.</div>` : ''}
      <button class="btn pri" ${mins ? 'disabled' : ''}>Entrar</button>
    </form></div>`;
}

const sel = (id, list, ph, val) => `<select class="in" id="${id}"><option value="">${ph}</option>${list.map(x => `<option value="${x.id}" ${x.id === val ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`;

function tabJogos() {
  const list = A.matches.slice().sort((a, b) => (b.round ?? 0) - (a.round ?? 0) || new Date(a.kickoff || 0) - new Date(b.kickoff || 0));
  return `<form class="card stack" data-form="addMatch">
    <b>Novo jogo</b>
    <div class="grid2"><div><label class="lbl" for="mr">Jornada</label><input class="in" id="mr" type="number" min="1"></div>
      <div><label class="lbl" for="mf">Campo</label><input class="in" id="mf" placeholder="Campo 1"></div></div>
    <label class="lbl" for="mh">Casa</label>${sel('mh', A.teams, 'Escolher equipa')}
    <label class="lbl" for="ma">Fora</label>${sel('ma', A.teams, 'Escolher equipa')}
    <label class="lbl" for="mk">Data e hora</label><input class="in" id="mk" type="datetime-local">
    <button class="btn pri">Criar jogo</button></form>`
    + list.map(m => {
      const [h, a] = scoreOf(m, A.events);
      const ev = A.events.filter(e => e.match_id === m.id).sort((x, y) => y.minute - x.minute);
      return `<div class="card">
        <div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(tn(m.home_team))} ${h} - ${a} ${esc(tn(m.away_team))}</b>
          <span class="pill ${m.status === 'live' ? 'live' : ''}">${{ scheduled: 'Agendado', live: 'A decorrer', finished: 'Terminado' }[m.status]}</span></div>
        <div class="ko">${m.round ? 'Jornada ' + m.round : ''}${m.field ? ' · ' + esc(m.field) : ''}${m.kickoff ? ' · ' + esc(fmtDate(m.kickoff)) : ''}</div>
        <div class="linkbox">${esc(linkOf(m.id))}</div>
        <div class="grid2" style="margin-bottom:8px">
          <button class="btn sm" data-copy="${m.id}">Copiar link</button>
          <button class="btn sm" data-newlink="${m.id}">Novo link</button>
          <button class="btn sm" data-lineup="${m.id}">Formação</button>
          <button class="btn sm" data-reset="${m.id}">Repor jogo</button></div>
        ${ev.length ? `<details><summary class="ko" style="min-height:36px;display:flex;align-items:center">Eventos (${ev.length})</summary>${ev.map(e => `<div class="row"><span>${e.minute}' · ${esc({ goal: 'Golo', yellow: 'Amarelo', red: 'Vermelho' }[e.type])}${e.cancelled ? ' (anulado)' : ''}<small>${esc(tn(e.team_id))} · ${esc(P(e.player_id)?.name || '—')}</small></span><button class="btn bad sm" data-delev="${e.id}">Apagar</button></div>`).join('')}</details>` : ''}
        <button class="btn bad sm" style="margin-top:8px" data-delmatch="${m.id}">Apagar jogo</button></div>`;
    }).join('');
}

function tabEquipas() {
  return `<form class="card stack" data-form="addTeam"><b>Nova equipa</b>
    <label class="lbl" for="tn">Nome</label><input class="in" id="tn" required>
    <label class="lbl" for="tc">Categoria (opcional)</label><input class="in" id="tc" placeholder="Ex.: Seniores">
    <label class="lbl" for="tl">Link do logo (opcional)</label><input class="in" id="tl" type="url" placeholder="https://…">
    <button class="btn pri">Adicionar</button></form>`
    + A.teams.slice().sort((a, b) => a.name.localeCompare(b.name)).map(t => `<div class="card" style="display:flex;align-items:center;gap:10px">${badge(t)}<span style="flex:1">${esc(t.name)}<small class="ko" style="display:block">${esc(t.category || '')}</small></span><button class="btn bad sm" data-delteam="${t.id}">Apagar</button></div>`).join('');
}

function tabJogadores() {
  const tid = A.pickTeam || '';
  const ps = A.players.filter(p => p.team_id === tid).sort((a, b) => (a.number ?? 999) - (b.number ?? 999));
  return `<div class="card stack"><label class="lbl" for="pt" style="margin-top:0">Equipa</label>${sel('pt', A.teams, 'Escolher equipa', tid)}</div>`
    + (tid ? `<form class="card stack" data-form="addPlayer"><b>Novo jogador ou treinador</b>
      <label class="lbl" for="pn">Nome</label><input class="in" id="pn" required>
      <div class="grid2"><div><label class="lbl" for="pu">Número</label><input class="in" id="pu" type="number" min="0"></div>
      <div><label class="lbl" for="pr">Função</label><select class="in" id="pr"><option value="jogador">Jogador</option><option value="treinador">Treinador</option></select></div></div>
      <button class="btn pri">Adicionar</button></form>`
      + ps.map(p => `<div class="row"><span>${esc(p.number ?? '')} ${esc(p.name)}${p.role === 'treinador' ? '<small>Treinador</small>' : ''}</span><button class="btn bad sm" data-delplayer="${p.id}">Apagar</button></div>`).join('') : '');
}

function tabMultas() {
  const tid = A.finePick || '';
  const ps = A.players.filter(p => p.team_id === tid);
  return `<form class="card stack" data-form="addFine"><b>Nova multa</b>
    <label class="lbl" for="ft">Equipa</label>${sel('ft', A.teams, 'Escolher equipa', tid)}
    <label class="lbl" for="fp">Pessoa (vazio = multa coletiva)</label><select class="in" id="fp"><option value="">Coletiva</option>${ps.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select>
    <label class="lbl" for="fk">Motivo</label><select class="in" id="fk">${Object.entries(KIND).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
    <label class="lbl" for="fa">Valor (MT)</label><input class="in" id="fa" type="number" min="0" step="0.01" required>
    <button class="btn pri">Registar multa</button></form>`
    + A.fines.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map(f => `<div class="card">
      <b>${esc(P(f.player_id)?.name || 'Coletiva')}</b> · ${esc(tn(f.team_id))}<div class="ko">${KIND[f.kind]} · ${money(f.amount)} · em falta ${money(f.amount - f.paid)}</div>
      <div style="display:flex;gap:8px;margin-top:8px"><input class="in" style="flex:1" type="number" min="0" step="0.01" value="${f.paid}" data-paid="${f.id}" aria-label="Valor pago">
      <button class="btn sm" data-savepaid="${f.id}">Guardar pago</button><button class="btn bad sm" data-delfine="${f.id}">Apagar</button></div></div>`).join('');
}

function tabInscricoes() {
  return A.teams.slice().sort((a, b) => a.name.localeCompare(b.name)).map(t => {
    const r = A.regs.find(x => x.team_id === t.id) || { fee: 0, paid: 0 };
    return `<div class="card"><b>${esc(t.name)}</b>
      <div class="grid2"><div><label class="lbl">Inscrição (MT)</label><input class="in" type="number" min="0" step="0.01" value="${r.fee}" data-fee="${t.id}"></div>
      <div><label class="lbl">Pago (MT)</label><input class="in" type="number" min="0" step="0.01" value="${r.paid}" data-rpaid="${t.id}"></div></div>
      <button class="btn sm" style="margin-top:8px" data-savereg="${t.id}">Guardar</button></div>`;
  }).join('') || '<div class="empty">Cria primeiro as equipas.</div>';
}

function draw() {
  const app = $('#app');
  if (!A.session) { app.innerHTML = drawLogin(); return; }
  const body = { jogos: tabJogos, equipas: tabEquipas, jogadores: tabJogadores, multas: tabMultas, inscricoes: tabInscricoes }[A.tab]();
  app.innerHTML = `<header class="top" style="margin:0 -16px"><span style="width:8px"></span><h1 style="text-align:left">Administrador</h1><button class="btn sm" id="out">Sair</button></header>
    <div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" aria-selected="${A.tab === k}" data-tab="${k}">${l}</button>`).join('')}</div>${body}`;
}

/* ---------- formação ---------- */
function lineupDialog(mid) {
  const m = A.matches.find(x => x.id === mid), dlg = $('#dlg');
  const L = m.lineup || {};
  const side = (key, tid) => {
    const l = L[key] || {}, ps = A.players.filter(p => p.team_id === tid);
    const cur = p => (l.starters || []).includes(p.id) ? 'S' : (l.subs || []).includes(p.id) ? 'U' : '';
    const coaches = ps.filter(p => p.role === 'treinador');
    return `<div class="sec">${esc(tn(tid))}</div>
      <label class="lbl">Treinador</label><select class="in" data-coach="${key}"><option value="">—</option>${coaches.map(p => `<option value="${p.id}" ${l.coach === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`
      + ps.filter(p => p.role === 'jogador').sort((a, b) => (a.number ?? 999) - (b.number ?? 999)).map(p => `<div class="row"><span>${esc(p.number ?? '')} ${esc(p.name)}</span>
        <select class="in" style="width:130px;min-height:38px" data-lp="${key}:${p.id}"><option value="">—</option><option value="S" ${cur(p) === 'S' ? 'selected' : ''}>Titular</option><option value="U" ${cur(p) === 'U' ? 'selected' : ''}>Suplente</option></select></div>`).join('');
  };
  dlg.innerHTML = `<h2 style="margin:0">Formação</h2><p class="ko" style="margin:4px 0 0">Máximo 11 titulares e 7 suplentes por equipa.</p>
    <div style="max-height:60vh;overflow:auto">${side('home', m.home_team)}${side('away', m.away_team)}</div>
    <div class="grid2" style="margin-top:12px"><button class="btn" id="cx" type="button">Cancelar</button><button class="btn pri" id="ok" type="button">Guardar</button></div>`;
  dlg.showModal();
  $('#cx', dlg).onclick = () => dlg.close();
  $('#ok', dlg).onclick = async () => {
    const out = {};
    for (const key of ['home', 'away']) {
      const st = [], su = [];
      $$(`[data-lp^="${key}:"]`, dlg).forEach(s => { const id = s.dataset.lp.split(':')[1]; if (s.value === 'S') st.push(id); else if (s.value === 'U') su.push(id); });
      if (st.length > 11 || su.length > 7) return toast('Máximo 11 titulares e 7 suplentes por equipa.');
      out[key] = { starters: st, subs: su, coach: $(`[data-coach="${key}"]`, dlg).value || null };
    }
    const r = await run(sb.from('matches').update({ lineup: out }).eq('id', mid), 'Formação guardada');
    if (r) dlg.close();
  };
}

/* ---------- eventos ---------- */
document.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'login') {
    const email = $('#em').value.trim(), password = $('#pw').value;
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      const l = lock(); const n = (l.n || 0) + 1;
      setLock(n >= 3 ? { n: 0, until: Date.now() + 15 * 60000 } : { n });
      A.loginErr = n >= 3 ? '' : `Credenciais inválidas. Tentativas: ${n}/3.`;
      draw();
    } else { setLock({}); A.loginErr = ''; }
    return;
  }
  const f = e.target.dataset.form; if (!f) return;
  if (f === 'addTeam') {
    await run(sb.from('teams').insert({ name: $('#tn').value.trim(), category: $('#tc').value.trim() || null, logo_url: $('#tl').value.trim() || null }), 'Equipa adicionada');
  } else if (f === 'addPlayer') {
    await run(sb.from('players').insert({ team_id: A.pickTeam, name: $('#pn').value.trim(), number: $('#pu').value === '' ? null : +$('#pu').value, role: $('#pr').value }), 'Adicionado');
  } else if (f === 'addMatch') {
    const h = $('#mh').value, a = $('#ma').value;
    if (!h || !a || h === a) return toast('Escolhe duas equipas diferentes.');
    const r = await sb.from('matches').insert({ round: $('#mr').value ? +$('#mr').value : null, field: $('#mf').value.trim() || null, home_team: h, away_team: a, kickoff: $('#mk').value ? new Date($('#mk').value).toISOString() : null }).select('id').single();
    if (r.error) return toast('Erro: ' + r.error.message);
    await run(sb.from('match_tokens').insert({ match_id: r.data.id }), 'Jogo criado');
  } else if (f === 'addFine') {
    if (!A.finePick) return toast('Escolhe a equipa.');
    await run(sb.from('fines').insert({ team_id: A.finePick, player_id: $('#fp').value || null, kind: $('#fk').value, amount: +$('#fa').value }), 'Multa registada');
  }
});

document.addEventListener('change', e => {
  if (e.target.id === 'pt') { A.pickTeam = e.target.value; draw(); }
  if (e.target.id === 'ft') { A.finePick = e.target.value; draw(); const s = $('#ft'); if (s) s.value = A.finePick; }
});

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (b.id === 'out') return sb.auth.signOut();
  if (d.tab) { A.tab = d.tab; return draw(); }
  if (d.copy) { const l = linkOf(d.copy); try { await navigator.clipboard.writeText(l); toast('Link copiado'); } catch { toast('Seleciona e copia o link manualmente.'); } return; }
  if (d.newlink) return confirm('Gerar um novo link? O link antigo deixa de funcionar.') && run(sb.from('match_tokens').update({ token: crypto.randomUUID() }).eq('match_id', d.newlink), 'Novo link gerado');
  if (d.lineup) return lineupDialog(d.lineup);
  if (d.reset) return confirm('Repor o jogo? Apaga todos os eventos e volta a "Agendado".') && (async () => {
    await sb.from('events').delete().eq('match_id', d.reset);
    await run(sb.from('matches').update({ status: 'scheduled', started_at: null }).eq('id', d.reset), 'Jogo reposto');
  })();
  if (d.delev) return confirm('Apagar este evento?') && run(sb.from('events').delete().eq('id', d.delev), 'Apagado');
  if (d.delmatch) return confirm('Apagar o jogo e todos os eventos?') && run(sb.from('matches').delete().eq('id', d.delmatch), 'Jogo apagado');
  if (d.delteam) return confirm('Apagar a equipa e os seus jogadores?') && run(sb.from('teams').delete().eq('id', d.delteam), 'Equipa apagada');
  if (d.delplayer) return confirm('Apagar?') && run(sb.from('players').delete().eq('id', d.delplayer), 'Apagado');
  if (d.delfine) return confirm('Apagar a multa?') && run(sb.from('fines').delete().eq('id', d.delfine), 'Multa apagada');
  if (d.savepaid) return run(sb.from('fines').update({ paid: +$(`[data-paid="${d.savepaid}"]`).value || 0 }).eq('id', d.savepaid), 'Guardado');
  if (d.savereg) return run(sb.from('registrations').upsert({ team_id: d.savereg, fee: +$(`[data-fee="${d.savereg}"]`).value || 0, paid: +$(`[data-rpaid="${d.savereg}"]`).value || 0 }), 'Guardado');
});

/* ---------- arranque ---------- */
sb.auth.onAuthStateChange((_ev, s) => {
  A.session = s;
  if (s) load(); else draw();
});
sb.auth.getSession().then(({ data }) => { A.session = data.session; if (A.session) load(); else draw(); });
sb.channel('admin')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => A.session && load())
  .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, () => A.session && load())
  .subscribe();
