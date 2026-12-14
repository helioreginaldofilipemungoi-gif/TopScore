'use strict';
// Camada de dados: Supabase (vários telemóveis) ou demonstração (um só navegador).

function aleatorio(n = 24) {
  const letras = 'abcdefghijkmnpqrstuvwxyz23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => letras[b % 32]).join('');
}
// Comparação que ignora a ordem das chaves (a base de dados pode reordená-las).
function estavel(v) {
  if (Array.isArray(v)) return '[' + v.map(estavel).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + estavel(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
const guardarLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } };
const lerLocal = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };

const TABELAS = ['teams', 'players', 'matches', 'fines', 'red_paid', 'transfers'];

function criarDemo() {
  const CHAVE = 'pb-demo-v1';
  const ouvintes = [];
  function inicial() {
    const hoje = new Date();
    const dia = (n) => { const d = new Date(hoje); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); };
    const jogo = (id, round, data, hora, a, b, status, events) => ({ id, round, match_date: data, kickoff: hora, home_id: a, away_id: b,
      status, base_ms: status === 'fim' ? 5400000 : 0, since_ms: null, events, version: 0 });
    const ev = (id, min, type, team, player, assist) => ({ id, min, type, team, player, assist: assist || null });
    return {
      settings: { competition: 'Campeonato do Bairro (exemplo)', fee: 1500, red_fine: 200, about: '', liga_n: 4, liga_voltas: 1, grupos_n: 2, grupo_tam: 3, grupos_voltas: 1 },
      teams: [['Equipa A', 1500], ['Equipa B', 1000], ['Equipa C', 1500], ['Equipa D', 500]].map((t, i) => ({ id: i + 1, name: t[0], fee_paid: t[1], coach: 'Treinador Exemplo ' + (i + 1), comp: 'liga', grp: '' }))
        .concat([['Equipa E', 'A'], ['Equipa F', 'A'], ['Equipa G', 'A'], ['Equipa H', 'B'], ['Equipa I', 'B']]
          .map((t, i) => ({ id: 5 + i, name: t[0], fee_paid: 0, coach: '', comp: 'grupos', grp: t[1] }))),
      players: [{ team_id: 1, number: 5, name: 'Jogador Exemplo' }].concat([1, 2, 3, 4].flatMap((t) =>
        [12, 13, 14].map((n) => ({ team_id: t, number: n, name: 'Suplente ' + n })))),
      matches: [
        jogo(1, 1, dia(-7), '17:00', 1, 3, 'fim', [ev('a', 3, 'goal', 'A', 9), ev('b', 19, 'goal', 'B', 11), ev('c', 44, 'goal', 'A', 7, 8)]),
        jogo(2, 1, dia(-7), '18:30', 2, 4, 'fim', [ev('d', 12, 'goal', 'A', 6), ev('e', 34, 'red', 'B', 5)]),
        jogo(3, 2, dia(0), '17:00', 1, 4, 'pre', []),
        jogo(4, 2, dia(0), '18:30', 2, 3, 'pre', [])
      ],
      fines: [{ id: 1, team_id: 4, player_name: null, reason: MOTIVOS[0], amount: 500, paid: false }],
      red_paid: [], transfers: [], tokens: []
    };
  }
  const carregar = () => { let bd = lerLocal(CHAVE); if (!bd) { bd = inicial(); guardarLocal(CHAVE, bd); } return bd; };
  const alterar = (f) => { const bd = carregar(); const r = f(bd); guardarLocal(CHAVE, bd); ouvintes.forEach((o) => o()); return r; };
  const igual = (linha, chave) => Object.keys(chave).every((k) => linha[k] === chave[k]);
  window.addEventListener('storage', (e) => { if (e.key === CHAVE) ouvintes.forEach((o) => o()); });
  function gravarJogo(bd, id, estado, base) {
    const m = bd.matches.find((x) => x.id === id);
    if (m.version !== base) return { ok: false, motivo: 'conflito', jogo: { ...m } };
    Object.assign(m, estado, { version: base + 1 });
    return { ok: true, jogo: { ...m } };
  }
  const doToken = (bd, t) => (bd.tokens.find((x) => x.token === t) || {}).match_id;
  function permitido(bd, t, equipa) {
    const m = bd.matches.find((x) => x.id === doToken(bd, t));
    if (!m || m.status === 'fim' || ![m.home_id, m.away_id].includes(equipa)) throw new Error('Sem permissão');
  }
  return {
    demo: true,
    agora: () => Date.now(),
    ler: async () => carregar(),
    ouvir: (f) => { ouvintes.push(f); },
    org: {
      ler: async (t) => { const bd = carregar(); return bd.matches.find((m) => m.id === doToken(bd, t)) || null; },
      guardar: async (t, estado, base) => alterar((bd) => {
        const id = doToken(bd, t);
        if (!id) return { ok: false, motivo: 'link' };
        const m = bd.matches.find((x) => x.id === id);
        if (m.status === 'fim') return { ok: false, motivo: 'conflito', jogo: { ...m } };
        return gravarJogo(bd, id, estado, base);
      }),
      jogador: async (t, team_id, number, name) => alterar((bd) => {
        permitido(bd, t, team_id);
        const resto = bd.players.filter((p) => !igual(p, { team_id, number }));
        if (number > 11 && resto.filter((p) => p.team_id === team_id && p.number > 11).length >= MAX_SUPLENTES) throw new Error('Máximo de suplentes');
        bd.players = resto.concat([{ team_id, number, name }]);
      }),
      apagarSuplente: async (t, team_id, number) => alterar((bd) => {
        permitido(bd, t, team_id);
        if (number > 11) bd.players = bd.players.filter((p) => !igual(p, { team_id, number }));
      }),
      treinador: async (t, id, coach) => alterar((bd) => {
        permitido(bd, t, id);
        bd.teams.find((x) => x.id === id).coach = coach;
      })
    },
    admin: {
      sessao: async () => !!sessionStorage.getItem('pb-demo-admin'),
      entrar: async (email, senha) => { if (senha !== 'demo123') throw new Error('Palavra-passe errada.'); sessionStorage.setItem('pb-demo-admin', '1'); },
      sair: async () => { sessionStorage.removeItem('pb-demo-admin'); },
      tokens: async () => carregar().tokens,
      inserir: async (tab, linha) => alterar((bd) => {
        if (tab === 'matches') linha = { status: 'pre', base_ms: 0, since_ms: null, events: [], version: 0, ...linha };
        if (tab === 'teams') linha = { fee_paid: 0, ...linha };
        bd[tab].push({ id: Math.max(0, ...bd[tab].map((x) => x.id || 0)) + 1, ...linha });
      }),
      inserirVarios: async (tab, linhas) => alterar((bd) => {
        let id = Math.max(0, ...bd[tab].map((x) => x.id || 0));
        linhas.forEach((l) => bd[tab].push({ status: 'pre', base_ms: 0, since_ms: null, events: [], version: 0, match_date: null, kickoff: null, ...l, id: ++id }));
      }),
      substituir: async (tab, linha, chaves) => alterar((bd) => {
        const k = Object.fromEntries(chaves.map((c) => [c, linha[c]]));
        bd[tab] = bd[tab].filter((x) => !igual(x, k)).concat([linha]);
      }),
      atualizar: async (tab, chave, mudar) => alterar((bd) => {
        if (tab === 'settings') Object.assign(bd.settings, mudar);
        else bd[tab].filter((x) => igual(x, chave)).forEach((x) => Object.assign(x, mudar));
      }),
      apagar: async (tab, chave) => alterar((bd) => {
        bd[tab] = bd[tab].filter((x) => !igual(x, chave));
        if (tab === 'matches') bd.tokens = bd.tokens.filter((x) => x.match_id !== chave.id);
      }),
      guardarJogo: async (id, estado, base) => alterar((bd) => gravarJogo(bd, id, estado, base))
    },
    conta: null
  };
}

function criarSupabase(cfg, papel) {
  const sb = window.supabase.createClient(cfg.url, cfg.chave, {
    auth: { storageKey: 'pb-sessao-' + papel, persistSession: papel !== 'organizador', autoRefreshToken: papel !== 'organizador' }
  });
  const ver = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  // O relógio usa a hora do servidor, para os minutos coincidirem em telemóveis com horas diferentes.
  let desvio = lerLocal('pb-desvio') || 0;
  async function acertarRelogio() {
    const t0 = Date.now();
    const servidor = ver(await sb.rpc('server_now'));
    desvio = Math.round(Number(servidor) - (t0 + Date.now()) / 2);
    guardarLocal('pb-desvio', desvio);
  }
  acertarRelogio().catch(() => {});
  window.addEventListener('online', () => acertarRelogio().catch(() => {}));
  const filtrar = (q, chave) => Object.entries(chave).reduce((a, [k, v]) => a.eq(k, v), q);
  return {
    demo: false,
    agora: () => Date.now() + desvio,
    ler: async () => {
      const partes = await Promise.all(TABELAS.map((t) => sb.from(t).select('*').order(t === 'players' ? 'number' : t === 'red_paid' ? 'event_id' : 'id')));
      const bd = Object.fromEntries(TABELAS.map((t, i) => [t, ver(partes[i])]));
      bd.settings = ver(await sb.from('settings').select('*').eq('id', 1).single());
      return bd;
    },
    ouvir: (f) => {
      sb.channel('pb-' + aleatorio(6)).on('postgres_changes', { event: '*', schema: 'public' }, () => f()).subscribe();
      // Reserva para redes fracas, caso o tempo real falhe.
      setInterval(f, 10000);
      window.addEventListener('online', f);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) f(); });
    },
    org: {
      ler: async (t) => ver(await sb.rpc('org_ler', { p_token: t })),
      guardar: async (t, e, base) => ver(await sb.rpc('org_guardar', {
        p_token: t, p_status: e.status, p_base: e.base_ms, p_since: e.since_ms, p_events: e.events, p_version: base })),
      jogador: async (t, equipa, n, nome) => { ver(await sb.rpc('org_jogador', { p_token: t, p_team: equipa, p_numero: n, p_nome: nome })); },
      apagarSuplente: async (t, equipa, n) => { ver(await sb.rpc('org_apagar_suplente', { p_token: t, p_team: equipa, p_numero: n })); },
      treinador: async (t, equipa, nome) => { ver(await sb.rpc('org_treinador', { p_token: t, p_team: equipa, p_nome: nome })); }
    },
    admin: {
      sessao: async () => {
        const { session } = ver(await sb.auth.getSession());
        return !!session && ver(await sb.rpc('is_admin')) === true;
      },
      entrar: async (email, password) => {
        ver(await sb.auth.signInWithPassword({ email, password }));
        if (ver(await sb.rpc('is_admin')) !== true) { await sb.auth.signOut(); throw new Error('Esta conta não é de administrador.'); }
      },
      sair: async () => { await sb.auth.signOut(); },
      tokens: async () => ver(await sb.from('match_tokens').select('*')),
      inserir: async (tab, linha) => { ver(await sb.from(tab === 'tokens' ? 'match_tokens' : tab).insert(linha)); },
      inserirVarios: async (tab, linhas) => { ver(await sb.from(tab).insert(linhas)); },
      substituir: async (tab, linha, chaves) => { ver(await sb.from(tab).upsert(linha, { onConflict: chaves.join(',') })); },
      atualizar: async (tab, chave, mudar) => { ver(await filtrar(sb.from(tab).update(mudar), chave)); },
      apagar: async (tab, chave) => { ver(await filtrar(sb.from(tab === 'tokens' ? 'match_tokens' : tab).delete(), chave)); },
      guardarJogo: async (id, e, base) => {
        const linhas = ver(await sb.from('matches').update({ ...e, version: base + 1 }).eq('id', id).eq('version', base).select());
        if (linhas.length) return { ok: true, jogo: linhas[0] };
        return { ok: false, motivo: 'conflito', jogo: ver(await sb.from('matches').select('*').eq('id', id).single()) };
      }
    },
    conta: {
      atual: async () => { const { session } = ver(await sb.auth.getSession()); return session ? session.user.email : null; },
      entrar: async (email, password) => { ver(await sb.auth.signInWithPassword({ email, password })); },
      registar: async (email, password, nome) => { ver(await sb.auth.signUp({ email, password, options: { data: { nome } } })); },
      sair: async () => { await sb.auth.signOut(); },
      social: async (provider) => { ver(await sb.auth.signInWithOAuth({ provider, options: { redirectTo: location.href.split('#')[0] } })); },
      recuperar: async (email) => { ver(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] })); },
      novaSenha: async (password) => { ver(await sb.auth.updateUser({ password })); },
      aoRecuperar: (f) => { sb.auth.onAuthStateChange((evento) => { if (evento === 'PASSWORD_RECOVERY') setTimeout(f, 0); }); }
    }
  };
}

function criarDados(papel) {
  const cfg = window.PB_CONFIG || {};
  return cfg.url && cfg.chave ? criarSupabase(cfg, papel) : criarDemo();
}

// Mantém uma cópia atual dos dados, avisa quando mudam e guarda-a para abrir sem rede.
function acompanhar(dados, aoMudar) {
  let texto = '', pedido = 0;
  const estado = { bd: lerLocal('pb-copia'), semRede: false };
  async function atualizar() {
    const n = ++pedido;
    try {
      const bd = await dados.ler();
      if (n !== pedido) return;
      const t = estavel(bd);
      const mudou = t !== texto || estado.semRede;
      texto = t; estado.bd = bd; estado.semRede = false;
      if (!dados.demo) guardarLocal('pb-copia', { ...bd, tokens: undefined });
      if (mudou) aoMudar();
    } catch (e) {
      if (n === pedido && !estado.semRede) { estado.semRede = true; aoMudar(); }
    }
  }
  if (dados.demo) estado.bd = null;
  dados.ouvir(atualizar);
  atualizar();
  estado.atualizar = atualizar;
  return estado;
}
