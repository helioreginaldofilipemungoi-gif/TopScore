'use strict';
(() => {
  const raiz = document.getElementById('app');
  const dados = criarDados('publico');
  let menu = false, pesquisa = '', registar = false, mensagem = '', verSenha = false, recuperacao = false, conta = null, toast = null, vistos = null;
  const form = { nome: '', email: '', senha: '' };
  const desenhar = () => montar(raiz, ecra);
  const fonte = acompanhar(dados, () => { avisarGolos(); desenhar(); });
  const ir = (caminho) => {
    menu = false;
    if (location.hash === '#/' + caminho) desenhar(); else location.hash = '#/' + caminho;
  };
  window.addEventListener('hashchange', () => { menu = false; mensagem = ''; form.senha = ''; desenhar(); window.scrollTo(0, 0); });
  if (dados.conta) dados.conta.atual().then((e) => { conta = e; desenhar(); }).catch(() => {});

  if (dados.conta) dados.conta.aoRecuperar(() => { recuperacao = true; ir('conta'); });

  function avisarGolos() {
    const agora = new Map();
    for (const m of fonte.bd.matches) for (const e of m.events) if (e.type === 'goal' && !e.annulled) agora.set(m.id + e.id, [m, e]);
    if (vistos && lerLocal('pb-avisos')) {
      for (const [k, [m, e]] of agora) {
        if (vistos.has(k) || !aDecorrer(m)) continue;
        toast = 'Golo! ' + nomeEquipa(fonte.bd, idEquipa(m, e.team)) + ' · ' + golos(m, 'A') + ' - ' + golos(m, 'B');
        setTimeout(() => { toast = null; desenhar(); }, 6000);
      }
    }
    vistos = new Set(agora.keys());
  }

  const estadoJogo = (m) => (aDecorrer(m) ? 'AO VIVO · ' + ESTADOS[m.status] + ' · ' + relogio(decorrido(m, dados.agora()))
    : m.status === 'fim' ? 'Fim' : ESTADOS[m.status]);
  const meio = (m) => (m.status === 'pre' ? (m.kickoff || '').slice(0, 5) || 'x' : golos(m, 'A') + ' - ' + golos(m, 'B'));
  const resultado = (bd, m) => nomeEquipa(bd, m.home_id) + ' ' + (m.status === 'pre' ? 'x' : meio(m)) + ' ' + nomeEquipa(bd, m.away_id);
  const placar = (bd, m, grande) => h('div', { class: grande ? 'placar grande' : 'placar' },
    h('span', {}, nomeEquipa(bd, m.home_id)), h('span', { class: 'res' }, meio(m)), h('span', {}, nomeEquipa(bd, m.away_id)));
  const sinal = (m) => h('div', { class: aDecorrer(m) ? 'centro vivo' : 'centro sub', 'data-jogo': m.id }, estadoJogo(m));
  const item = (texto, sub, classe) => h('div', { class: 'cartao' }, h('span', { class: classe || 'forte' }, texto), sub ? h('span', { class: 'sub' }, sub) : null);
  const ligacao = (texto, sub, acao) => h('button', { class: 'cartao', onclick: acao }, h('span', { class: 'forte' }, texto), sub ? h('span', { class: 'sub' }, sub) : null);
  const seccao = (titulo, itens, vazio) => [h('div', { class: 'seccao' }, titulo), itens.length ? itens : item(vazio || 'Sem registos.', '', 'sub')];
  const ordenar = (a, b) => (b.match_date || '').localeCompare(a.match_date || '') || (a.kickoff || '').localeCompare(b.kickoff || '');

  // Todos os jogos por jornada, jogados ou por jogar.
  function calendario(bd) {
    const rondas = [...new Set(bd.matches.map((x) => x.round))].sort((a, b) => a - b);
    return rondas.length ? rondas.map((r) => seccao('Jornada ' + r, bd.matches.filter((x) => x.round === r)
      .map((x) => ligacao(resultado(bd, x), dataLegivel(x.match_date) + (x.kickoff ? ' ' + x.kickoff.slice(0, 5) : '') + ' · ' + compDe(bd, x.home_id),
        () => ir('jogo/' + x.id + '/' + (x.status === 'pre' ? 'previa' : 'eventos')))))) : item('O calendário ainda não foi publicado.');
  }

  function tabela(bd, marcadas, ids) {
    const blocos = ids ? [{ nome: compDe(bd, ids[0]), ids }] : competicoes(bd);
    return [blocos.map((c) => [h('div', { class: 'seccao' }, c.nome), tabelaClassificacao(bd, c.ids, marcadas)]),
      h('div', { class: 'sub' }, 'Só contam jogos terminados. Vitória 3, empate 1. Desempate: pontos, diferença de golos, golos marcados.')];
  }

  function formacoes(bd, m) {
    // Disposição 4-4-2 ilustrativa; os nomes são os registados pelo organizador ou administrador.
    const pos = [[1, 183, 30], [2, 48, 92], [3, 138, 92], [4, 228, 92], [5, 318, 92], [6, 48, 158], [7, 138, 158], [8, 228, 158], [11, 318, 158], [9, 122, 215], [10, 244, 215]];
    const jogador = (equipa, n, x, y, fora) => h('div', { class: fora ? 'jogador fora' : 'jogador', style: 'left:' + (x / 3.66) + '%;top:' + (y / 5.2) + '%' },
      h('b', {}, n), h('span', {}, nomeJogador(bd, equipa, n)));
    const linhas = svg('M8 8h350v504H8zM8 260h350M141 260a42 42 0 1 0 84 0a42 42 0 1 0-84 0M83 8h200v76H83zM83 436h200v76H83z', '0 0 366 520');
    linhas.style.color = '#fff';
    return [h('div', { class: 'forte' }, nomeEquipa(bd, m.home_id) + ' · em cima'),
      h('div', { class: 'campo' }, linhas,
        pos.map((p) => jogador(m.home_id, p[0], p[1], p[2], false)),
        pos.map((p) => jogador(m.away_id, p[0], 366 - p[1], 520 - p[2], true))),
      h('div', { class: 'forte' }, nomeEquipa(bd, m.away_id) + ' · em baixo'),
      h('div', { class: 'sub' }, 'Disposição ilustrativa (4-4-2).'),
      h('div', { class: 'duas' }, [m.home_id, m.away_id].map((id) => h('div', { class: 'cartao' },
        h('b', {}, nomeEquipa(bd, id)),
        h('span', { class: 'sub' }, 'Treinador'),
        h('span', {}, treinador(bd, id) || 'Por registar'),
        h('span', { class: 'sub', style: 'padding-top:8px' }, 'Suplentes'),
        suplentes(bd, id).length ? suplentes(bd, id).slice(0, MAX_SUPLENTES).map((j) => h('span', {}, h('b', {}, j.number), ' ' + j.name))
          : h('span', {}, 'Por registar'))))];
  }

  function separador(bd, m, aba) {
    const lados = ['A', 'B'];
    if (aba === 'eventos') return seccao('Eventos', m.events.slice().reverse().map((e) => {
      const d = descrever(bd, m, e);
      return item(e.min + "' · " + d.titulo, d.detalhe, e.annulled ? 'forte riscado' : 'forte');
    }), 'Sem lances registados.');
    if (aba === 'formacoes') return formacoes(bd, m);
    if (aba === 'classificacao') return tabela(bd, [m.home_id, m.away_id], (competicoes(bd).find((c) => c.ids.includes(m.home_id)) || {}).ids);
    if (aba === 'jornadas') return calendario(bd);
    if (aba === 'analise') {
      if (m.status === 'pre') return item('Disponível depois de o jogo começar.');
      const conta = (lado, f) => m.events.filter((e) => e.team === lado && f(e)).length;
      const stats = [['Golos', (e) => e.type === 'goal' && !e.annulled], ['Golos anulados', (e) => !!e.annulled],
        ['Cartões amarelos', (e) => e.type === 'yellow'], ['Cartões vermelhos', (e) => e.type === 'red']];
      return [seccao('Números do jogo', stats.map((s) => item(s[0] + ': ' + lados.map((l) => conta(l, s[1])).join(' - ')))),
        seccao('Marcadores', m.events.filter((e) => e.type === 'goal' && !e.annulled).map((e) => item(descrever(bd, m, e).detalhe, e.min + "' · " + nomeEquipa(bd, idEquipa(m, e.team)))), 'Sem golos.')];
    }
    // Prévia: só jornadas anteriores.
    const antes = bd.matches.filter((x) => x.status === 'fim' && x.round < m.round);
    const tab = classificacao(bd, antes, (competicoes(bd).find((c) => c.ids.includes(m.home_id)) || {}).ids);
    const ids = [m.home_id, m.away_id];
    const partes = ids.map((id) => {
      const meus = antes.filter((x) => x.home_id === id || x.away_id === id).sort((a, b) => b.round - a.round);
      const i = tab.findIndex((r) => r.id === id), r = tab[i];
      if (!meus.length || !r) return seccao(nomeEquipa(bd, id) + ' antes do jogo', [], 'Sem jogos anteriores.');
      const forma = meus.map((x) => { const l = x.home_id === id ? 'A' : 'B'; const f = golos(x, l), c = golos(x, outro(l)); return f > c ? 'V' : f === c ? 'E' : 'D'; });
      return seccao(nomeEquipa(bd, id) + ' antes do jogo', [item((i + 1) + 'º lugar · ' + r.pts + (r.pts === 1 ? ' ponto' : ' pontos'), 'Golos: ' + r.gm + ' marcados, ' + r.gs + ' sofridos'),
        item('Forma: ' + forma.join(' '), 'Do mais recente para o mais antigo'), meus.map((x) => item(resultado(bd, x), 'Jornada ' + x.round))]);
    });
    const diretos = antes.filter((x) => ids.includes(x.home_id) && ids.includes(x.away_id));
    return [partes, seccao('Confrontos diretos', diretos.map((x) => item(resultado(bd, x), dataLegivel(x.match_date))), 'Ainda não se defrontaram nesta época.')];
  }

  function resultados(bd) {
    const q = pesquisa.trim().toLowerCase();
    const jogos = bd.matches.filter((m) => !q || [m.home_id, m.away_id].some((id) => nomeEquipa(bd, id).toLowerCase().includes(q))).sort(ordenar);
    const dias = [...new Set(jogos.map((m) => m.match_date))];
    if (!jogos.length) return item('Nenhum jogo encontrado.');
    return dias.map((d) => seccao(dataLegivel(d), jogos.filter((m) => m.match_date === d)
      .map((m) => h('button', { class: 'cartao', onclick: () => ir('jogo/' + m.id + '/' + (m.status === 'pre' ? 'previa' : 'eventos')) }, placar(bd, m), sinal(m)))));
  }

  const nomesCategorias = ['Multas individuais', 'Multas coletivas', 'Saldo das inscrições', 'Valor a pagar por equipa'];
  function disciplina(bd, partes) {
    if (!partes[1]) return ligacao(bd.settings.competition, 'Ver situação disciplinar', () => ir('disciplina/1'));
    const { individuais, coletivas } = multas(bd), tt = totais(bd), mt = (v) => v + ' MT';
    const falta = (l) => l.reduce((s, f) => s + (f.paid ? 0 : f.amount), 0);
    const emFalta = [falta(individuais), falta(coletivas), tt.reduce((s, t) => s + t.inscricao, 0), tt.reduce((s, t) => s + t.total, 0)];
    const c = partes[2];
    if (c === undefined) return nomesCategorias.map((n, i) => ligacao(n, 'Em falta: ' + mt(emFalta[i]), () => ir('disciplina/1/' + i)));
    const linha = (f) => 'Multa ' + mt(f.amount) + ' · Em falta ' + mt(f.paid ? 0 : f.amount);
    const lista = [
      () => individuais.map((f) => item(f.player_name, 'Clube: ' + nomeEquipa(bd, f.team_id) + ' · ' + f.reason + ' · ' + linha(f))),
      () => coletivas.map((f) => item(nomeEquipa(bd, f.team_id), f.reason + ' · ' + linha(f))),
      () => tt.map((t) => item(t.equipa.name, 'Inscrição ' + mt(bd.settings.fee) + ' · pago ' + mt(t.equipa.fee_paid) + ' · em falta ' + mt(t.inscricao))),
      () => tt.map((t) => item(t.equipa.name + ' · em falta ' + mt(t.total), 'Inscrição ' + t.inscricao + ' + individuais ' + t.ind + ' + coletivas ' + t.col))
    ][c];
    return lista ? seccao('Valor em falta: ' + mt(emFalta[c]), lista()) : null;
  }

  function jogadores(bd) {
    const mapa = new Map();
    const obter = (equipa, n) => { const k = equipa + '-' + n; if (!mapa.has(k)) mapa.set(k, { equipa, n, g: 0, a: 0 }); return mapa.get(k); };
    for (const p of bd.players) if (p.name) obter(p.team_id, p.number);
    for (const m of bd.matches) for (const e of m.events.filter((x) => x.type === 'goal' && !x.annulled)) {
      if (e.player && !e.own) obter(idEquipa(m, e.team), e.player).g++;
      if (e.assist) obter(idEquipa(m, e.team), e.assist).a++;
    }
    return seccao('Golos e assistências', [...mapa.values()].sort((x, y) => y.g - x.g || y.a - x.a || x.equipa - y.equipa || x.n - y.n)
      .map((p) => item(('Nº ' + p.n + ' ' + nomeJogador(bd, p.equipa, p.n)).trim() + ' · ' + nomeEquipa(bd, p.equipa), 'Golos: ' + p.g + ' · Assistências: ' + p.a)));
  }

  // Executa uma ação da conta e mostra o resultado; na demonstração não há contas.
  async function comConta(acao, sucesso) {
    if (!dados.conta) mensagem = 'Disponível quando a base de dados estiver ligada.';
    else {
      try { await acao(); mensagem = sucesso || ''; conta = await dados.conta.atual(); }
      catch (e) { mensagem = 'Não foi possível: ' + e.message; }
    }
    desenhar();
  }

  function paginaConta() {
    const voltar = h('div', { class: 'linha' }, seta(() => ir('')));
    const aviso = mensagem ? h('div', { class: 'aviso', role: 'status' }, mensagem) : null;
    if (conta && !recuperacao) return h('div', { class: 'entrada' }, voltar, item('Sessão iniciada', conta),
      h('button', { onclick: async () => { await dados.conta.sair(); conta = null; desenhar(); } }, 'Terminar sessão'));
    let botao;
    const pronto = () => (recuperacao ? form.senha : form.email.trim() && form.senha && (!registar || form.nome.trim()));
    const campo = (k, rotulo, tipo, auto) => h('input', { type: tipo, 'data-k': k, value: form[k], placeholder: rotulo, 'aria-label': rotulo, autocomplete: auto,
      oninput: (e) => { form[k] = e.target.value; botao.disabled = !pronto(); } });
    const senha = (rotulo) => h('div', { class: 'senha' }, campo('senha', rotulo, verSenha ? 'text' : 'password', registar || recuperacao ? 'new-password' : 'current-password'),
      h('button', { 'aria-label': verSenha ? 'Esconder palavra-passe' : 'Mostrar palavra-passe', 'aria-pressed': String(verSenha), onclick: () => { verSenha = !verSenha; desenhar(); } },
        svg('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0')));
    const principal = (texto, acao) => { botao = h('button', { class: 'entrar', onclick: acao }, texto); botao.disabled = !pronto(); return botao; };
    if (recuperacao) return h('div', { class: 'entrada' }, voltar, h('h1', {}, 'Nova palavra-passe'), senha('Nova palavra-passe'),
      principal('Guardar', () => comConta(async () => { await dados.conta.novaSenha(form.senha); recuperacao = false; form.senha = ''; }, 'Palavra-passe alterada.')), aviso);
    const social = (classe, id, texto) => h('button', { class: classe, onclick: () => comConta(() => dados.conta.social(id)) }, texto);
    return h('div', { class: 'entrada' }, voltar, h('h1', {}, registar ? 'Registar' : 'Iniciar sessão'),
      registar ? campo('nome', 'Nome', 'text', 'name') : null,
      campo('email', 'E-mail', 'email', 'email'), senha('Palavra-passe'),
      registar ? null : h('button', { class: 'texto direita', onclick: () => {
        if (!form.email.trim()) { mensagem = 'Escreve primeiro o teu e-mail.'; return desenhar(); }
        comConta(() => dados.conta.recuperar(form.email.trim()), 'Se o e-mail tiver conta, vais receber uma mensagem para mudar a palavra-passe.');
      } }, 'Esqueceu a palavra-passe?'),
      principal(registar ? 'Registar' : 'Iniciar sessão', () => comConta(async () => {
        if (registar) await dados.conta.registar(form.email.trim(), form.senha, form.nome.trim());
        else await dados.conta.entrar(form.email.trim(), form.senha);
        form.senha = '';
      }, registar ? 'Conta criada. Verifica o teu e-mail para confirmar.' : '')),
      aviso,
      h('div', { class: 'divisor' }, 'Acesso rápido'),
      social('facebook', 'facebook', 'Iniciar sessão com o Facebook'),
      social('google', 'google', 'Entrar com conta do Google'),
      h('div', { class: 'rodape' }, registar ? 'Já tem conta? ' : 'Não tem conta? ',
        h('button', { class: 'texto', onclick: () => { registar = !registar; mensagem = ''; form.senha = ''; desenhar(); } }, registar ? 'Iniciar sessão' : 'Registar-se')));
  }

  const PAGINAS = { competicoes: 'Competições', calendario: 'Calendário', equipas: 'Equipas', jogadores: 'Jogadores', transferencias: 'Transferências', disciplina: 'Situação Disciplinar', definicoes: 'Definições', conta: 'Iniciar sessão ou registar' };

  // "Todos contra todos" e "Grupos" abrem em páginas separadas, cada uma só com as suas tabelas.
  const TIPOS_COMP = { liga: 'Todos contra todos', grupos: 'Grupos' };
  function paginaCompeticoes(bd, tipo) {
    const cf = configComp(bd), todas = competicoes(bd);
    const blocos = { liga: todas.filter((c) => c.nome === TIPOS_COMP.liga), grupos: todas.filter((c) => c.nome !== TIPOS_COMP.liga) };
    const voltas = (v) => (v === 2 ? '2 voltas' : '1 volta');
    if (!TIPOS_COMP[tipo]) return Object.keys(TIPOS_COMP).map((k) => ligacao(TIPOS_COMP[k],
      (k === 'liga' ? blocos.liga.reduce((n, c) => n + c.ids.length, 0) + ' equipas · ' + voltas(cf.ligaVoltas)
        : blocos.grupos.length + ' grupos · ' + voltas(cf.gruposVoltas)), () => ir('competicoes/' + k)));
    if (!blocos[tipo].length) return item('Ainda não há equipas nesta competição.');
    return [blocos[tipo].map((c) => [tipo === 'grupos' ? h('div', { class: 'seccao' }, c.nome) : null, tabelaClassificacao(bd, c.ids, [])]),
      h('div', { class: 'sub' }, 'Só contam jogos terminados. Vitória 3, empate 1. Desempate: pontos, diferença de golos, golos marcados.')];
  }

  function gaveta() {
    const fechar = () => { menu = false; desenhar(); };
    return h('div', { class: 'fundo' }, h('nav', { class: 'gaveta' },
      h('button', { class: 'escuro linha', onclick: () => ir('conta') }, h('span', { class: 'cresce' }, PAGINAS.conta), svg('M9 5l7 7-7 7')),
      h('hr', { style: 'width:100%' }),
      ['transferencias', 'competicoes', 'calendario', 'equipas', 'jogadores', 'disciplina'].map((p) => h('button', { onclick: () => ir(p) }, PAGINAS[p])),
      h('hr', { style: 'width:100%' }),
      h('button', { onclick: () => ir('definicoes') }, PAGINAS.definicoes),
      h('button', { onclick: fechar }, 'Fechar')),
    h('button', { class: 'cresce', 'aria-label': 'Fechar menu', style: 'background:transparent;border:0', onclick: fechar }));
  }

  function ecra() {
    const bd = fonte.bd;
    const partes = location.hash.slice(2).split('/').filter(Boolean);
    const pagina = partes[0] || '';
    const topo = h('div', { class: 'topo' },
      h('div', { class: 'linha' }, h('button', { class: 'icone', 'aria-label': 'Abrir menu', onclick: () => { menu = true; desenhar(); } }, svg('M3 6h18M3 12h18M3 18h18')),
        h('span', { class: 'cresce titulo' }, 'Jogos do Bairro')),
      h('input', { type: 'search', 'aria-label': 'Pesquisar equipa', placeholder: 'Pesquisar equipa', 'data-k': 'q', value: pesquisa,
        oninput: (e) => { pesquisa = e.target.value; if (location.hash.length > 2) history.replaceState(null, '', '#/'); desenhar(); } }));
    const avisos = [dados.demo ? h('div', { class: 'aviso' }, 'Demonstração: dados de exemplo, só neste navegador.') : null,
      fonte.semRede ? h('div', { class: 'erro' }, 'Sem rede. Os resultados podem estar desatualizados.') : null];
    if (!bd) return [topo, avisos, h('div', { class: 'corpo' }, 'A carregar.')];
    if (pagina === 'conta') return [paginaConta(), menu ? gaveta() : null];
    let corpo;
    if (pagina === 'jogo') {
      const m = bd.matches.find((x) => x.id === Number(partes[1]));
      const aba = partes[2] || 'eventos';
      const abas = [['previa', 'Prévia'], ['eventos', 'Eventos'], ['formacoes', 'Formações'], ['analise', 'Análise'], ['classificacao', 'Classificação'], ['jornadas', 'Jornadas']];
      corpo = !m ? [seta(() => ir('')), item('Jogo não encontrado.')] : [
        h('div', { class: 'cartao' }, h('div', { class: 'linha' }, seta(() => ir('')), h('span', { class: 'cresce sub' }, 'Jornada ' + m.round + ' · ' + dataLegivel(m.match_date))), placar(bd, m, true), sinal(m)),
        h('div', { class: 'abas', style: 'padding:0' }, abas.map((a) => h('button', { 'aria-pressed': String(a[0] === aba), onclick: () => { location.replace('#/jogo/' + m.id + '/' + a[0]); } }, a[1]))),
        separador(bd, m, aba)];
    } else if (PAGINAS[pagina]) {
      const voltar = () => ir((pagina === 'disciplina' || pagina === 'competicoes') && partes.length > 1 ? partes.slice(0, -1).join('/') : '');
      const equipas = bd.teams.slice().sort((a, b) => a.name.localeCompare(b.name));
      const conteudo = {
        competicoes: () => paginaCompeticoes(bd, partes[1]),
        calendario: () => calendario(bd),
        equipas: () => equipas.map((t) => ligacao(t.name, compDe(bd, t.id) + ' · Ver jogos', () => { pesquisa = t.name; ir(''); })),
        jogadores: () => jogadores(bd),
        transferencias: () => seccao('Transferências', bd.transfers.slice().reverse().map((t) => item(t.player_name + ' · ' + nomeEquipa(bd, t.from_team) + ' para ' + nomeEquipa(bd, t.to_team), t.note)), 'Sem transferências registadas.'),
        disciplina: () => disciplina(bd, partes),
        definicoes: () => ligacao('Avisos de golos com a página aberta', lerLocal('pb-avisos') ? 'Ligado' : 'Desligado', () => { guardarLocal('pb-avisos', !lerLocal('pb-avisos')); desenhar(); })
      }[pagina]();
      const titulo = pagina === 'disciplina' && partes[2] !== undefined ? nomesCategorias[partes[2]]
        : pagina === 'competicoes' && TIPOS_COMP[partes[1]] ? TIPOS_COMP[partes[1]] : PAGINAS[pagina];
      corpo = [h('div', { class: 'linha' }, seta(voltar), h('span', { class: 'titulo' }, titulo)), conteudo];
    } else {
      corpo = [h('div', { class: 'titulo' }, 'Resultados'), resultados(bd)];
    }
    return [topo, avisos, h('main', { class: 'corpo' }, corpo), menu ? gaveta() : null, toast ? h('div', { class: 'toast', role: 'status' }, toast) : null];
  }

  setInterval(() => {
    if (!fonte.bd) return;
    for (const el of raiz.querySelectorAll('[data-jogo]')) {
      const m = fonte.bd.matches.find((x) => x.id === Number(el.dataset.jogo));
      if (m) el.textContent = estadoJogo(m);
    }
  }, 250);
  desenhar();
})();
