'use strict';
// Funções partilhadas pelas três plataformas.

function h(tag, atr, ...filhos) {
  const el = document.createElement(tag);
  if (tag === 'button') el.type = 'button';
  const depois = [];
  for (const [k, v] of Object.entries(atr || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') depois.push(() => { el.value = v; });
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat(Infinity)) {
    if (f !== null && f !== undefined && f !== false) el.append(f.nodeType ? f : String(f));
  }
  depois.forEach((f) => f());
  return el;
}

function svg(caminho, caixa = '0 0 24 24') {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', caixa);
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2.2');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('aria-hidden', 'true');
  if (caixa === '0 0 24 24') { s.setAttribute('width', '22'); s.setAttribute('height', '22'); }
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', caminho);
  s.append(p);
  return s;
}
const seta = (acao, rotulo = 'Voltar') => h('button', { class: 'icone', 'aria-label': rotulo, onclick: acao }, svg('M19 12H5M11 6l-6 6 6 6'));

// Redesenha o ecrã sem perder o foco, o cursor nem a posição da página.
// Enquanto o dedo está num botão, o redesenho espera para não engolir o toque.
let premido = false, pendente = null;
document.addEventListener('pointerdown', () => { premido = true; });
for (const ev of ['pointerup', 'pointercancel']) {
  document.addEventListener(ev, () => setTimeout(() => {
    premido = false;
    if (pendente) { const p = pendente; pendente = null; p(); }
  }, 0));
}
function montar(raiz, desenhar) {
  const aplicar = () => {
    const a = document.activeElement;
    const chave = a && a.dataset ? a.dataset.k : null;
    let ini = null, fim = null;
    try { ini = a.selectionStart; fim = a.selectionEnd; } catch (e) { /* sem cursor */ }
    const y = window.scrollY;
    raiz.replaceChildren(...[desenhar()].flat(Infinity).filter(Boolean));
    window.scrollTo(0, y);
    if (chave) {
      const novo = raiz.querySelector('[data-k="' + chave + '"]');
      if (novo) {
        novo.focus({ preventScroll: true });
        try { if (ini !== null) novo.setSelectionRange(ini, fim); } catch (e) { /* sem cursor */ }
      }
    }
  };
  if (premido) pendente = aplicar; else aplicar();
}

const ESTADOS = { pre: 'Por começar', p1: '1ª parte', int: 'Intervalo', p2: '2ª parte', fim: 'Terminado' };
const MOTIVOS = ['Falta de comparência', 'Não pagamento da ficha técnica', 'Cartão vermelho'];
const TIPOS = { goal: 'Golo', yellow: 'Cartão amarelo', red: 'Cartão vermelho' };
const NUMEROS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MAX_SUPLENTES = 7;
const compDe = (bd, id) => { const t = bd.teams.find((x) => x.id === id) || {}; return t.comp === 'grupos' ? 'Grupo ' + t.grp : 'Todos contra todos'; };
// Duas competições separadas: uma liga (todos contra todos) e grupos.
function competicoes(bd) {
  const grupos = [...new Set(bd.teams.filter((t) => t.comp === 'grupos').map((t) => t.grp))].sort();
  return [{ nome: 'Todos contra todos', ids: bd.teams.filter((t) => t.comp !== 'grupos').map((t) => t.id) }]
    .concat(grupos.map((g) => ({ nome: 'Grupo ' + g, ids: bd.teams.filter((t) => t.comp === 'grupos' && t.grp === g).map((t) => t.id) })))
    .filter((c) => c.ids.length);
}

// Configuração das competições (com valores por omissão para bases antigas).
// A, B, ... Z, AA, AB, ... (sem limite prático de grupos).
const letraGrupo = (i) => (i >= 26 ? String.fromCharCode(65 + Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
const porLetra = (a, b) => a.length - b.length || a.localeCompare(b);
function configComp(bd) {
  const s = bd.settings || {};
  const usados = [...new Set(bd.teams.filter((t) => t.comp === 'grupos').map((t) => t.grp))];
  return { ligaN: s.liga_n || bd.teams.filter((t) => t.comp !== 'grupos').length, ligaVoltas: s.liga_voltas || 1,
    gruposN: s.grupos_n || usados.length, grupoTam: s.grupo_tam || 4, gruposVoltas: s.grupos_voltas || 1 };
}
// Cruzamentos pelo método do círculo: cada equipa joga contra todas as outras, uma vez por volta.
// A 2.ª volta repete as jornadas com o mando de campo trocado.
function cruzamentos(ids, voltas, porVolta) {
  const eq = ids.slice(); if (eq.length % 2) eq.push(null);
  const n = eq.length, jorn = n - 1, res = [];
  let arr = eq.slice();
  for (let r = 0; r < jorn; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i], b = arr[n - 1 - i];
      if (a === null || b === null) continue;
      const trocar = i === 0 ? r % 2 === 1 : false;
      const [c, v] = trocar ? [b, a] : [a, b];
      res.push({ round: r + 1, home_id: c, away_id: v });
      if (voltas === 2) res.push({ round: r + 1 + (porVolta || jorn), home_id: v, away_id: c });
    }
    arr = [arr[0], arr[n - 1]].concat(arr.slice(1, n - 1));
  }
  return res.sort((x, y) => x.round - y.round);
}
// Só devolve os jogos que ainda não existem.
function emFalta(bd, fixos) {
  const conta = {};
  bd.matches.forEach((m) => { const k = Math.min(m.home_id, m.away_id) + '-' + Math.max(m.home_id, m.away_id); conta[k] = (conta[k] || 0) + 1; });
  return fixos.filter((x) => { const k = Math.min(x.home_id, x.away_id) + '-' + Math.max(x.home_id, x.away_id); if (conta[k] > 0) { conta[k]--; return false; } return true; });
}

const outro = (lado) => (lado === 'A' ? 'B' : 'A');
const idEquipa = (jogo, lado) => (lado === 'A' ? jogo.home_id : jogo.away_id);
const nomeEquipa = (bd, id) => (bd.teams.find((t) => t.id === id) || {}).name || 'Equipa';
const nomeJogador = (bd, equipa, n) => (bd.players.find((p) => p.team_id === equipa && p.number === n) || {}).name || '';
const golos = (jogo, lado) => jogo.events.filter((e) => e.type === 'goal' && e.team === lado && !e.annulled).length;
const aDecorrer = (jogo) => jogo.status === 'p1' || jogo.status === 'p2';
const decorrido = (jogo, agora) => jogo.base_ms + (jogo.since_ms ? Math.max(0, agora - jogo.since_ms) : 0);
function relogio(ms) {
  const t = Math.floor(ms / 1000);
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
}
const dataLegivel = (d) => (d ? d.split('-').reverse().join('/') : 'Sem data');

const suplentes = (bd, equipa) => bd.players.filter((p) => p.team_id === equipa && p.number > 11).sort((a, b) => a.number - b.number);
const numerosEquipa = (bd, equipa) => NUMEROS.concat(suplentes(bd, equipa).map((p) => p.number));
const treinador = (bd, equipa) => (bd.teams.find((t) => t.id === equipa) || {}).coach || '';

// Editor de treinador, titulares e suplentes (organizador e administrador).
const novosSuplentes = {};
function editorPlantel(bd, equipa, { jogador, apagar, mudarTreinador, redesenhar, avisar }) {
  const novo = novosSuplentes[equipa] || (novosSuplentes[equipa] = { n: '', nome: '' });
  const lista = suplentes(bd, equipa);
  const nomeDe = (n) => h('label', { class: 'linha' }, 'Nº ' + n,
    h('input', { maxlength: 40, placeholder: 'Nome do jogador', 'data-k': 'j' + equipa + '-' + n, value: nomeJogador(bd, equipa, n),
      onchange: (e) => jogador(equipa, n, e.target.value.trim()) }));
  const usado = (n) => bd.matches && bd.matches.some((m) => m.events.some((e) => ['A', 'B'].some((l) => idEquipa(m, l) === equipa &&
    ((e.player === n && (e.own ? outro(e.team) : e.team) === l) || (e.assist === n && e.team === l)))));
  return [
    h('label', {}, 'Treinador', h('input', { maxlength: 40, placeholder: 'Nome do treinador', 'data-k': 't' + equipa, value: treinador(bd, equipa),
      onchange: (e) => mudarTreinador(equipa, e.target.value.trim()) })),
    h('div', { class: 'forte' }, 'Titulares'),
    NUMEROS.map(nomeDe),
    h('div', { class: 'forte' }, 'Suplentes (' + lista.length + ' de ' + MAX_SUPLENTES + ')'),
    lista.map((p) => h('div', { class: 'linha' }, h('div', { class: 'cresce' }, nomeDe(p.number)),
      h('button', { class: 'perigo', 'aria-label': 'Remover suplente número ' + p.number, onclick: () => {
        if (usado(p.number)) return avisar('O Nº ' + p.number + ' já tem lances registados e não pode ser removido.');
        apagar(equipa, p.number);
      } }, 'Remover'))),
    lista.length >= MAX_SUPLENTES ? null : h('div', { class: 'cartao' },
      h('label', {}, 'Número do suplente', h('input', { type: 'number', min: 12, max: 99, 'data-k': 'sn' + equipa, value: novo.n, oninput: (e) => { novo.n = e.target.value; } })),
      h('label', {}, 'Nome', h('input', { maxlength: 40, 'data-k': 'sj' + equipa, value: novo.nome, oninput: (e) => { novo.nome = e.target.value; } })),
      h('button', { class: 'primario', onclick: async () => {
        const n = Number(novo.n), nome = novo.nome.trim();
        if (!Number.isInteger(n) || n < 12 || n > 99 || lista.some((p) => p.number === n) || !nome) return avisar('Indica o nome e um número livre entre 12 e 99.');
        if (await jogador(equipa, n, nome)) { novo.n = ''; novo.nome = ''; redesenhar(); }
      } }, 'Adicionar suplente'))
  ];
}

function quem(bd, jogo, lado, n) {
  if (!n) return 'Jogador não identificado';
  const nome = nomeJogador(bd, idEquipa(jogo, lado), n);
  return 'Nº ' + n + (nome ? ' ' + nome : '');
}
function descrever(bd, jogo, e) {
  let detalhe = quem(bd, jogo, e.own ? outro(e.team) : e.team, e.player);
  if (e.own) detalhe += ' (auto-golo)';
  if (e.assist) detalhe += ' · assistência ' + quem(bd, jogo, e.team, e.assist);
  if (e.second) detalhe += ' (2º amarelo)';
  if (e.annulled) detalhe += e.assist ? ' · golo e assistência não contam' : ' · golo não conta';
  if (e.edited) detalhe += ' · editado';
  return {
    titulo: (e.annulled ? 'Golo anulado' : TIPOS[e.type]) + ' · ' + nomeEquipa(bd, idEquipa(jogo, e.team)),
    detalhe: detalhe
  };
}

function classificacao(bd, jogos, ids) {
  const linhas = new Map(bd.teams.filter((t) => !ids || ids.includes(t.id)).map((t) => [t.id, { id: t.id, nome: t.name, j: 0, v: 0, e: 0, d: 0, gm: 0, gs: 0, pts: 0 }]));
  for (const m of jogos) {
    if (m.status !== 'fim') continue;
    for (const lado of ['A', 'B']) {
      const t = linhas.get(idEquipa(m, lado));
      if (!t) continue;
      const f = golos(m, lado), c = golos(m, outro(lado));
      t.j++; t.gm += f; t.gs += c;
      if (f > c) { t.v++; t.pts += 3; } else if (f === c) { t.e++; t.pts += 1; } else t.d++;
    }
  }
  return [...linhas.values()].sort((a, b) => b.pts - a.pts || (b.gm - b.gs) - (a.gm - a.gs) || b.gm - a.gm || a.nome.localeCompare(b.nome));
}

// Multas por cartão vermelho nascem dos lances; as restantes são registadas pelo administrador.
function multas(bd) {
  const individuais = [], coletivas = [];
  for (const m of bd.matches) {
    for (const e of m.events.filter((x) => x.type === 'red')) {
      const equipa = idEquipa(m, e.team);
      const pago = bd.red_paid.some((r) => r.match_id === m.id && r.event_id === e.id && r.paid);
      const nome = e.player ? (nomeJogador(bd, equipa, e.player) || 'Nome por registar') + ' (Nº ' + e.player + ')' : 'Jogador não identificado';
      individuais.push({ auto: true, match_id: m.id, event_id: e.id, team_id: equipa, player_name: nome,
        reason: 'Cartão vermelho · Jornada ' + m.round, amount: bd.settings.red_fine, paid: pago });
    }
  }
  for (const f of bd.fines) (f.player_name ? individuais : coletivas).push(f);
  return { individuais, coletivas };
}
function totais(bd) {
  const { individuais, coletivas } = multas(bd);
  const falta = (lista, id) => lista.filter((f) => f.team_id === id && !f.paid).reduce((s, f) => s + f.amount, 0);
  return bd.teams.map((t) => {
    const inscricao = Math.max(0, bd.settings.fee - t.fee_paid);
    const ind = falta(individuais, t.id), col = falta(coletivas, t.id);
    return { equipa: t, inscricao, ind, col, total: inscricao + ind + col };
  });
}

function tabelaClassificacao(bd, ids, marcadas = []) {
  return h('table', {}, h('tr', {}, ['#', 'Equipa', 'J', 'V', 'E', 'D', 'DG', 'Pts'].map((t) => h('th', {}, t))),
    classificacao(bd, bd.matches, ids).map((r, i) => h('tr', { class: marcadas.includes(r.id) ? 'marcada' : null },
      [i + 1, r.nome, r.j, r.v, r.e, r.d, (r.gm > r.gs ? '+' : '') + (r.gm - r.gs), r.pts].map((v) => h('td', {}, v)))));
}
