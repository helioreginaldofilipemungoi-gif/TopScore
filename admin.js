'use strict';
(() => {
  const raiz = document.getElementById('app');
  const dados = criarDados('admin');
  const A = dados.admin;
  const LIMITE = 3, BLOQUEIO_MS = 15 * 60 * 1000;
  const tentativas = () => { const t = lerLocal('pb-tentativas') || { n: 0, ate: 0 }; if (t.ate && t.ate <= Date.now()) return { n: 0, ate: 0 }; return t; };
  const bloqueadoAte = () => tentativas().ate;
  let menu = false, vista = null;
  const CORES = { jornadas: '#1547a8', classificacao: '#12663a', equipas: '#0b6e6e', multas: '#0b6e6e', transferencias: '#0b6e6e', definicoes: '#8a4b00', sobre: '#6b2fa0' };
  let dentro = null, aba = 'jogos', tokens = [], erro = '', controlo = null, confirmar = null;
  const f = { email: '', senha: '', round: '', data: '', hora: '', casa: '', fora: '', equipa: '', plantel: '', mEquipa: '', mMotivo: '', mNome: '', mValor: '', pag: {}, equipaLiga: '', equipaGrupo: '', manter: false, ver: false, info: '', grupoNovo: '', tJogador: '', tDe: '', tPara: '', tNota: '' };
  const desenhar = () => { if (!controlo) montar(raiz, ecra); };
  setInterval(() => { if (dentro === false && !controlo) { const antes = !!document.querySelector('[data-bloqueio]'); if (antes || bloqueadoAte()) desenhar(); } }, 1000);
  const fonte = acompanhar(dados, () => {
    if (controlo) { controlo.desenhar(); controlo.receber(); }
    if (dentro) lerTokens().then(desenhar); else desenhar();
  });
  async function lerTokens() { try { tokens = await A.tokens(); } catch (e) { /* mantém a lista anterior */ } }
  // Executa uma alteração, mostra o erro se falhar e atualiza o ecrã.
  async function fazer(acao, depois) {
    try { await acao(); erro = ''; if (depois) depois(); } catch (e) { erro = 'Não foi guardado: ' + e.message; }
    await lerTokens(); await fonte.atualizar(); desenhar();
  }
  const inteiro = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const campo = (k, rotulo, extra) => h('label', {}, rotulo, h('input', { 'data-k': k, value: f[k], oninput: (e) => { f[k] = e.target.value; }, onchange: desenhar, ...extra }));
  const escolha = (k, rotulo, opcoes) => h('label', {}, rotulo, h('select', { 'data-k': k, value: f[k], onchange: (e) => { f[k] = e.target.value; desenhar(); } },
    h('option', { value: '' }, 'Escolher'), opcoes.map((o) => h('option', { value: o[0] }, o[1]))));
  const equipas = () => fonte.bd.teams.map((t) => [t.id, t.name + (t.comp === 'grupos' ? ' · Grupo ' + t.grp : '')]);
  const botaoConfirmar = (id, texto, acao) => h('button', { class: 'perigo', onclick: () => {
    if (confirmar !== id) { confirmar = id; return desenhar(); }
    confirmar = null; fazer(acao);
  } }, confirmar === id ? 'Confirmar: ' + texto.toLowerCase() : texto);

  function linkDe(token) { return new URL('organizador.html', location.href).href + '#t=' + token; }

  function abrirJogo(id) {
    controlo = controloJogo(raiz, {
      dados, fonte, admin: true, chave: 'pb-admin-jogo-' + id,
      sair: () => { controlo.fechar(); controlo = null; fonte.atualizar(); desenhar(); },
      adaptador: {
        ler: async () => (await dados.ler()).matches.find((m) => m.id === id) || null,
        guardar: (e, base) => A.guardarJogo(id, e, base),
        jogador: (team_id, number, name) => A.substituir('players', { team_id, number, name }, ['team_id', 'number']),
        apagarSuplente: (team_id, number) => A.apagar('players', { team_id, number }),
        treinador: (id, coach) => A.atualizar('teams', { id }, { coach })
      }
    });
  }

  function jogos(bd) {
    const lista = bd.matches.slice().sort((a, b) => (a.status === 'fim') - (b.status === 'fim') || (a.match_date || '').localeCompare(b.match_date || '') || (a.kickoff || '').localeCompare(b.kickoff || ''));
    return [h('div', { class: 'sub' }, 'Envia cada link só ao organizador desse jogo. Quem tiver o link controla o jogo.'),
      lista.map((m) => {
        const t = tokens.find((x) => x.match_id === m.id);
        const nome = nomeEquipa(bd, m.home_id) + ' x ' + nomeEquipa(bd, m.away_id);
        const msg = t ? 'Link para controlar ' + nome + ': ' + linkDe(t.token) : '';
        return h('div', { class: 'cartao' }, h('b', {}, nome + (m.status === 'pre' ? '' : '  ' + golos(m, 'A') + ' - ' + golos(m, 'B'))),
          h('span', { class: 'sub' }, 'Jornada ' + m.round + ' · ' + dataLegivel(m.match_date) + ' ' + (m.kickoff || '').slice(0, 5) + ' · ' + ESTADOS[m.status] + ' · ' + compDe(bd, m.home_id)),
          m.status !== 'fim' && !t ? h('button', { class: 'primario', onclick: () => fazer(() => A.inserir('tokens', { match_id: m.id, token: aleatorio() })) }, 'Gerar link do jogo') : null,
          m.status !== 'fim' && t ? [h('div', { class: 'copiar' }, msg),
            h('a', { class: 'botao', href: 'https://wa.me/?text=' + encodeURIComponent(msg), target: '_blank', rel: 'noopener' }, 'Enviar por WhatsApp'),
            dados.demo ? h('a', { class: 'botao', style: 'background:#10213f', href: linkDe(t.token), target: '_blank' }, 'Abrir como organizador') : null,
            botaoConfirmar('t' + m.id, 'Cancelar link', () => A.apagar('tokens', { match_id: m.id }))] : null,
          m.status === 'pre' ? h('button', { onclick: () => {
            if (!f.data || !f.hora) { erro = 'Escolhe primeiro a data e a hora no formulário "Marcar novo jogo", mais abaixo.'; return desenhar(); }
            fazer(() => A.atualizar('matches', { id: m.id }, { match_date: f.data, kickoff: f.hora }));
          } }, 'Definir data e hora (do formulário abaixo)') : null,
          h('button', { onclick: () => abrirJogo(m.id) }, m.status === 'fim' ? 'Corrigir jogo' : 'Controlar eu'),
          m.status === 'pre' ? botaoConfirmar('m' + m.id, 'Apagar jogo', () => A.apagar('matches', { id: m.id })) : null);
      }),
      h('div', { class: 'seccao' }, 'Marcar novo jogo'),
      campo('round', 'Jornada', { type: 'number', min: 1 }), campo('data', 'Data', { type: 'date' }), campo('hora', 'Hora', { type: 'time' }),
      escolha('casa', 'Equipa da casa', equipas()), escolha('fora', 'Equipa visitante', equipas()),
      h('button', { class: 'primario', onclick: () => {
        if (!inteiro(f.round) || !f.data || !f.hora || !f.casa || !f.fora || f.casa === f.fora) { erro = 'Preenche tudo e escolhe duas equipas diferentes.'; return desenhar(); }
        if (compDe(bd, Number(f.casa)) !== compDe(bd, Number(f.fora))) { erro = 'As equipas têm de ser da mesma competição e do mesmo grupo.'; return desenhar(); }
        fazer(() => A.inserir('matches', { round: inteiro(f.round), match_date: f.data, kickoff: f.hora, home_id: Number(f.casa), away_id: Number(f.fora) }),
          () => { f.casa = f.fora = f.hora = ''; });
      } }, 'Marcar jogo')];
  }

  const seletor = (k, rotulo, opcoes, atual, guardar) => h('label', {}, rotulo,
    h('select', { 'data-k': k, value: String(atual), onchange: (e) => guardar(Number(e.target.value)) }, opcoes.map((o) => h('option', { value: String(o[0]) }, o[1]))));
  // Número livre (sem limite de equipas); só impede valores abaixo do que já existe.
  const numero = (k, rotulo, min, max, atual, guardar) => h('label', {}, rotulo,
    h('input', { type: 'number', inputmode: 'numeric', min, max, 'data-k': k, value: atual,
      onchange: (e) => { const v = Math.floor(Number(e.target.value)); if (!(v >= min && v <= max)) { erro = rotulo + ': escolhe um valor entre ' + min + ' e ' + max + '.'; return desenhar(); } guardar(v); } }));
  const numeros = (de, ate) => Array.from({ length: ate - de + 1 }, (_, i) => [de + i, String(de + i)]);
  const voltasOp = [[1, '1 volta (só ida)'], [2, '2 voltas (ida e volta)']];
  const defenir = (mudar) => fazer(() => A.atualizar('settings', { id: 1 }, mudar));
  // Mostra os cruzamentos por jornada e o botão que cria os jogos que faltam.
  function cruzamentosBloco(bd, chave, fixos, completo, aviso) {
    const novos = emFalta(bd, fixos);
    const porJornada = {};
    novos.forEach((x) => { (porJornada[x.round] = porJornada[x.round] || []).push(nomeEquipa(bd, x.home_id) + ' x ' + nomeEquipa(bd, x.away_id)); });
    return [h('div', { class: 'forte' }, 'Cruzamentos'),
      aviso ? h('div', { class: 'sub' }, aviso) : null,
      Object.keys(porJornada).map((r) => h('div', { class: 'cartao' }, h('b', {}, 'Jornada ' + r), porJornada[r].map((t) => h('span', { class: 'sub' }, t)))),
      !novos.length && completo ? h('div', { class: 'sub' }, 'Todos os jogos deste calendário já estão criados.') : null,
      h('button', { class: 'primario', disabled: !completo || !novos.length, onclick: () => fazer(() => A.inserirVarios('matches', novos)) },
        'Criar ' + novos.length + ' jogos (sem data nem hora)')];
  }

  function listaEquipas(bd) {
    const sel = Number(f.plantel);
    const c = configComp(bd);
    const liga = bd.teams.filter((t) => t.comp !== 'grupos');
    const usadas = [...new Set(bd.teams.filter((t) => t.comp === 'grupos').map((t) => t.grp))];
    const letras = [...new Set(Array.from({ length: c.gruposN }, (_, i) => letraGrupo(i)).concat(usadas))].sort(porLetra);
    const doGrupo = (g) => bd.teams.filter((t) => t.comp === 'grupos' && t.grp === g);
    const cheio = (g) => doGrupo(g).length >= c.grupoTam;
    const livres = letras.filter((g) => !cheio(g));
    const nomeInput = (t) => h('input', { 'data-k': 'e' + t.id, 'aria-label': 'Nome da equipa', maxlength: 40, value: t.name,
      onchange: (e) => { const n = e.target.value.trim(); if (n) fazer(() => A.atualizar('teams', { id: t.id }, { name: n })); } });
    const livre = (nome) => nome && !bd.teams.some((t) => t.name.toLowerCase() === nome.toLowerCase());
    const ligaCompleta = liga.length === c.ligaN;
    const gruposCompletos = letras.length === c.gruposN && letras.every((g) => doGrupo(g).length === c.grupoTam);
    const fixosGrupos = (() => {
      const porVolta = Math.max(0, ...letras.map((g) => { const n = doGrupo(g).length; return n % 2 ? n : n - 1; }));
      return letras.flatMap((g) => cruzamentos(doGrupo(g).map((t) => t.id), c.gruposVoltas, porVolta));
    })();
    return [
      h('div', { class: 'seccao' }, 'Todos contra todos · ' + liga.length + ' de ' + c.ligaN + ' equipas'),
      numero('ligaN', 'Quantas equipas participam', Math.max(2, liga.length), 1000, c.ligaN, (v) => defenir({ liga_n: v })),
      seletor('ligaV', 'Quantas voltas', voltasOp, c.ligaVoltas, (v) => defenir({ liga_voltas: v })),
      campo('equipaLiga', 'Nova equipa', { maxlength: 40 }),
      h('button', { class: 'primario', disabled: liga.length >= c.ligaN, onclick: () => {
        const nome = f.equipaLiga.trim();
        if (!livre(nome)) { erro = 'Escreve um nome que ainda não exista.'; return desenhar(); }
        fazer(() => A.inserir('teams', { name: nome, comp: 'liga', grp: '' }), () => { f.equipaLiga = ''; });
      } }, liga.length >= c.ligaN ? 'Liga completa' : 'Adicionar à liga'),
      liga.map(nomeInput),
      liga.length >= 2 ? cruzamentosBloco(bd, 'liga', cruzamentos(liga.map((t) => t.id), c.ligaVoltas), ligaCompleta,
        ligaCompleta ? '' : 'Faltam ' + Math.max(0, c.ligaN - liga.length) + ' equipas para criar os jogos.') : null,
      h('div', { class: 'seccao', style: 'padding-top:16px' }, 'Grupos · ' + c.gruposN + ' grupos de ' + c.grupoTam + ' equipas'),
      numero('gruposN', 'Quantos grupos', Math.max(1, usadas.length), 702, c.gruposN, (v) => defenir({ grupos_n: v })),
      numero('grupoTam', 'Equipas em cada grupo', Math.max(2, ...letras.map((g) => doGrupo(g).length)), 1000, c.grupoTam, (v) => defenir({ grupo_tam: v })),
      seletor('gruposV', 'Quantas voltas', voltasOp, c.gruposVoltas, (v) => defenir({ grupos_voltas: v })),
      campo('equipaGrupo', 'Nova equipa', { maxlength: 40 }),
      escolha('grupoNovo', 'Grupo', livres.map((g) => [g, 'Grupo ' + g])),
      h('button', { class: 'primario', disabled: !livres.length, onclick: () => {
        const nome = f.equipaGrupo.trim();
        if (!livre(nome) || !f.grupoNovo) { erro = 'Escreve um nome novo e escolhe o grupo.'; return desenhar(); }
        fazer(() => A.inserir('teams', { name: nome, comp: 'grupos', grp: f.grupoNovo }), () => { f.equipaGrupo = ''; });
      } }, livres.length ? 'Adicionar ao grupo' : 'Grupos completos'),
      letras.map((g) => [
        h('div', { class: 'forte' }, 'Grupo ' + g + ' · ' + doGrupo(g).length + ' de ' + c.grupoTam),
        doGrupo(g).map((t) => h('div', { class: 'linha' }, h('div', { class: 'cresce' }, nomeInput(t)),
          h('select', { 'data-k': 'g' + t.id, 'aria-label': 'Grupo de ' + t.name, style: 'width:96px', value: t.grp,
            onchange: (e) => fazer(() => A.atualizar('teams', { id: t.id }, { grp: e.target.value })) },
            letras.filter((x) => x === t.grp || !cheio(x)).map((x) => h('option', { value: x }, 'Grupo ' + x)))))]),
      fixosGrupos.length ? cruzamentosBloco(bd, 'grupos', fixosGrupos, gruposCompletos,
        gruposCompletos ? '' : 'Cada grupo tem de ter ' + c.grupoTam + ' equipas para criar os jogos.') : null,
      h('div', { class: 'seccao' }, 'Treinador e jogadores'), escolha('plantel', 'Equipa', equipas()),
      sel ? editorPlantel(bd, sel, {
        jogador: async (team_id, number, name) => { await fazer(() => A.substituir('players', { team_id, number, name }, ['team_id', 'number'])); return !erro; },
        apagar: (team_id, number) => fazer(() => A.apagar('players', { team_id, number })),
        mudarTreinador: (id, coach) => fazer(() => A.atualizar('teams', { id }, { coach })),
        redesenhar: desenhar,
        avisar: (m) => { erro = m; desenhar(); window.scrollTo(0, 0); }
      }) : null];
  }

  function financas(bd) {
    const { individuais, coletivas } = multas(bd);
    return [h('div', { class: 'seccao' }, 'Registar multa'),
      escolha('mEquipa', 'Equipa', equipas()), escolha('mMotivo', 'Motivo', MOTIVOS.map((m) => [m, m])),
      campo('mNome', 'Nome da pessoa (deixa vazio para multa coletiva)', { maxlength: 60 }), campo('mValor', 'Valor (MT)', { type: 'number', min: 1 }),
      h('button', { class: 'primario', onclick: () => {
        if (!f.mEquipa || !f.mMotivo || !inteiro(f.mValor)) { erro = 'Indica equipa, motivo e valor.'; return desenhar(); }
        fazer(() => A.inserir('fines', { team_id: Number(f.mEquipa), reason: f.mMotivo, player_name: f.mNome.trim() || null, amount: inteiro(f.mValor), paid: false }),
          () => { f.mEquipa = f.mMotivo = f.mNome = f.mValor = ''; });
      } }, 'Registar multa'),
      h('div', { class: 'seccao' }, 'Multas registadas'),
      individuais.concat(coletivas).map((m) => h('div', { class: 'cartao' },
        h('b', {}, (m.player_name ? m.player_name + ' · ' : '') + nomeEquipa(bd, m.team_id) + ' · ' + m.amount + ' MT'),
        h('span', { class: 'sub' }, m.reason + ' · ' + (m.paid ? 'Paga' : 'Por pagar')),
        h('button', { onclick: () => fazer(() => m.auto
          ? A.substituir('red_paid', { match_id: m.match_id, event_id: m.event_id, paid: !m.paid }, ['match_id', 'event_id'])
          : A.atualizar('fines', { id: m.id }, { paid: !m.paid })) }, m.paid ? 'Anular pagamento' : 'Marcar como paga'),
        m.auto ? null : botaoConfirmar('f' + m.id, 'Apagar multa', () => A.apagar('fines', { id: m.id })))),
      h('div', { class: 'seccao' }, 'Pagamento das inscrições'),
      totais(bd).map(({ equipa: t, inscricao }) => h('div', { class: 'cartao' }, h('b', {}, t.name + ' · em falta ' + inscricao + ' MT'),
        h('span', { class: 'sub' }, 'Pago ' + t.fee_paid + ' de ' + bd.settings.fee + ' MT'),
        h('div', { class: 'linha' }, h('input', { type: 'number', 'data-k': 'pg' + t.id, 'aria-label': 'Valor pago por ' + t.name, placeholder: 'Valor (negativo corrige)', value: f.pag[t.id] || '', oninput: (e) => { f.pag[t.id] = e.target.value; } }),
          h('button', { class: 'escuro', onclick: () => {
            const v = Math.trunc(Number(f.pag[t.id]) || 0);
            if (v) fazer(() => A.atualizar('teams', { id: t.id }, { fee_paid: Math.min(bd.settings.fee, Math.max(0, t.fee_paid + v)) }), () => { f.pag[t.id] = ''; });
          } }, 'Registar'))))];
  }

  const definicao = (bd, k, rotulo, numero) => h('label', {}, rotulo, h('input', { 'data-k': 's' + k, type: numero ? 'number' : 'text', value: bd.settings[k],
    onchange: (e) => { const v = numero ? inteiro(e.target.value) : e.target.value.trim(); if (v !== '') fazer(() => A.atualizar('settings', { id: 1 }, { [k]: v })); } }));
  const definicoes = (bd) => [definicao(bd, 'competition', 'Nome da competição', false), definicao(bd, 'fee', 'Inscrição por equipa (MT)', true),
    definicao(bd, 'red_fine', 'Multa por cartão vermelho (MT)', true)];
  const sobre = (bd) => [h('div', { class: 'sub' }, 'Texto sobre a competição e a organização.'),
    h('textarea', { 'data-k': 'sobre', rows: 10, maxlength: 2000, 'aria-label': 'Sobre nós', value: bd.settings.about || '',
      onchange: (e) => fazer(() => A.atualizar('settings', { id: 1 }, { about: e.target.value.trim() })) })];
  const tabela = (bd) => [competicoes(bd).map((c) => [h('div', { class: 'seccao' }, c.nome), tabelaClassificacao(bd, c.ids)]),
    h('div', { class: 'sub' }, 'Só contam jogos terminados. Vitória 3, empate 1. Desempate: pontos, diferença de golos, golos marcados.')];
  function jornadas(bd) {
    const rondas = [...new Set(bd.matches.map((m) => m.round))].sort((a, b) => b - a);
    if (!rondas.length) return h('div', { class: 'sub' }, 'Ainda não há jogos marcados.');
    return rondas.map((r) => [h('div', { class: 'seccao' }, 'Jornada ' + r),
      bd.matches.filter((m) => m.round === r).sort((a, b) => (a.match_date || '').localeCompare(b.match_date || '') || (a.kickoff || '').localeCompare(b.kickoff || '')).map((m) =>
        h('button', { class: 'cartao', onclick: () => abrirJogo(m.id) },
          h('span', { class: 'forte' }, nomeEquipa(bd, m.home_id) + (m.status === 'pre' ? ' x ' : ' ' + golos(m, 'A') + ' - ' + golos(m, 'B') + ' ') + nomeEquipa(bd, m.away_id)),
          h('span', { class: 'sub' }, dataLegivel(m.match_date) + ' ' + (m.kickoff || '').slice(0, 5) + ' · ' + ESTADOS[m.status] + ' · ' + compDe(bd, m.home_id))))]);
  }
  function mais(bd) {
    return [      h('div', { class: 'seccao' }, 'Registar transferência'),
      campo('tJogador', 'Jogador', { maxlength: 60 }), escolha('tDe', 'De', equipas()), escolha('tPara', 'Para', equipas()), campo('tNota', 'Nota (opcional)', { maxlength: 100 }),
      h('button', { class: 'primario', onclick: () => {
        if (!f.tJogador.trim() || !f.tDe || !f.tPara || f.tDe === f.tPara) { erro = 'Indica o jogador e duas equipas diferentes.'; return desenhar(); }
        fazer(() => A.inserir('transfers', { player_name: f.tJogador.trim(), from_team: Number(f.tDe), to_team: Number(f.tPara), note: f.tNota.trim() }),
          () => { f.tJogador = f.tDe = f.tPara = f.tNota = ''; });
      } }, 'Registar transferência'),
      bd.transfers.map((t) => h('div', { class: 'cartao' }, h('b', {}, t.player_name), h('span', { class: 'sub' }, nomeEquipa(bd, t.from_team) + ' para ' + nomeEquipa(bd, t.to_team)),
        botaoConfirmar('tr' + t.id, 'Apagar', () => A.apagar('transfers', { id: t.id }))))];
  }

  function ecra() {
    const topo = h('div', { class: 'topo' }, h('div', { class: 'linha' },
      dentro ? h('button', { class: 'icone', 'aria-label': 'Abrir menu', onclick: () => { menu = true; desenhar(); } }, svg('M3 6h18M3 12h18M3 18h18')) : null,
      h('span', { class: 'cresce titulo' }, 'Administrador'),
      dentro ? h('button', { onclick: async () => { await A.sair(); dentro = false; tokens = []; menu = false; vista = null; desenhar(); } }, 'Sair') : null));
    const avisos = [dados.demo ? h('div', { class: 'aviso' }, 'Demonstração: dados de exemplo, só neste navegador.') : null,
      erro ? h('div', { class: 'erro', role: 'alert' }, erro) : null, fonte.semRede ? h('div', { class: 'erro' }, 'Sem ligação à base de dados.') : null];
    if (dentro === null) return [topo, h('div', { class: 'corpo' }, 'A carregar.')];
    if (!dentro) {
      const ate = bloqueadoAte(), restam = LIMITE - tentativas().n;
      const falta = Math.max(0, Math.ceil((ate - Date.now()) / 1000));
      const caixa = (k, tipo, texto, extra) => h('input', { class: 'caixa', 'data-k': k, type: tipo, placeholder: texto, value: f[k], disabled: !!ate,
        oninput: (e) => { f[k] = e.target.value; }, ...extra });
      return [dados.demo ? h('div', { class: 'aviso' }, 'Demonstração: dados de exemplo, só neste navegador.') : null,
        h('form', { class: 'login', onsubmit: async (e) => {
          e.preventDefault();
          if (bloqueadoAte()) return desenhar();
          try {
            await A.entrar(f.email.trim(), f.senha);
            guardarLocal('pb-tentativas', { n: 0, ate: 0 }); guardarLocal('pb-manter', !!f.manter);
            try { sessionStorage.setItem('pb-aberta', '1'); } catch (z) { /* sem armazenamento */ }
            dentro = true; erro = ''; f.info = ''; f.senha = ''; await lerTokens(); await fonte.atualizar();
          } catch (x) {
            f.senha = '';
            if (/fetch|network|failed/i.test(x.message)) erro = 'Sem ligação. Esta tentativa não foi contada.';
            else {
              const n = tentativas().n + 1;
              guardarLocal('pb-tentativas', { n, ate: n >= LIMITE ? Date.now() + BLOQUEIO_MS : 0 });
              erro = n >= LIMITE ? '' : 'Palavra-passe ou email errados. Restam ' + (LIMITE - n) + (LIMITE - n === 1 ? ' tentativa.' : ' tentativas.');
            }
          }
          desenhar();
        } },
        h('h1', { class: 'login-titulo' }, 'Entrar na conta'),
        ate ? h('div', { class: 'login-erro', role: 'alert', 'data-bloqueio': true }, 'Demasiadas tentativas. Tenta de novo dentro de ' + Math.floor(falta / 60) + ':' + String(falta % 60).padStart(2, '0') + '.') : null,
        dados.demo ? null : caixa('email', 'email', 'Email', { autocomplete: 'username', 'aria-label': 'Email' }),
        h('div', { class: 'login-senha' },
          caixa('senha', f.ver ? 'text' : 'password', 'Palavra-passe', { autocomplete: 'current-password', 'aria-label': 'Palavra-passe' }),
          h('button', { class: 'login-olho', 'aria-label': f.ver ? 'Esconder palavra-passe' : 'Mostrar palavra-passe', disabled: !!ate,
            onclick: () => { f.ver = !f.ver; desenhar(); } }, svg(f.ver ? 'M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 3l18 18' : 'M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'))),
        erro ? h('div', { class: 'login-erro', role: 'alert' }, erro) : null,
        !ate && restam < LIMITE && !erro ? h('div', { class: 'sub' }, 'Tentativas restantes: ' + restam) : null,
        h('label', { class: 'login-manter' }, h('input', { type: 'checkbox', 'data-k': 'manter', checked: !!f.manter, disabled: !!ate, onchange: (e) => { f.manter = e.target.checked; } }), 'Mantenha-me com sessão iniciada'),
        h('button', { class: 'login-botao', type: 'submit', disabled: !!ate }, 'Iniciar Sessão'),
        h('div', { class: 'login-ajuda' }, 'Esqueceu a sua ', h('button', { class: 'login-link', onclick: () => {
          f.info = dados.demo ? 'Na demonstração a palavra-passe é demo123.' : 'Para redefinir: no Supabase abre Authentication > Users, escolhe a tua conta e usa "Send password recovery".'; desenhar(); } }, 'palavra-passe'), ' ?'),
        f.info ? h('div', { class: 'aviso', style: 'margin:0' }, f.info) : null),
        fonte.semRede ? h('div', { class: 'erro' }, 'Sem ligação à base de dados.') : null];
    }
    const bd = fonte.bd;
    if (!bd) return [topo, avisos, h('div', { class: 'corpo' }, 'A carregar.')];
    const gaveta = menu ? h('div', { class: 'fundo' }, h('nav', { class: 'gaveta' },
      [['jornadas', 'Jornadas'], ['classificacao', 'Classificação'], ['equipas', 'Equipas'], ['multas', 'Multas'], ['transferencias', 'Transferências'], ['definicoes', 'Definições'], ['sobre', 'Sobre nós']].map((p) => h('button', { style: 'background:' + CORES[p[0]] + ';color:#fff;border:0;font-weight:700', onclick: () => { vista = p[0]; menu = false; erro = ''; desenhar(); window.scrollTo(0, 0); } }, p[1])),
      h('button', { onclick: () => { menu = false; desenhar(); } }, 'Fechar')),
      h('button', { class: 'cresce', 'aria-label': 'Fechar menu', style: 'background:transparent;border:0', onclick: () => { menu = false; desenhar(); } })) : null;
    if (vista) {
      const t = { definicoes: ['Definições', definicoes], sobre: ['Sobre nós', sobre], jornadas: ['Jornadas', jornadas], classificacao: ['Classificação', tabela], equipas: ['Equipas', listaEquipas], multas: ['Multas', financas], transferencias: ['Transferências', mais] }[vista];
      return [topo, avisos, h('div', { class: 'corpo' }, h('div', { class: 'linha' }, seta(() => { vista = null; desenhar(); }), h('span', { class: 'titulo', style: 'color:' + CORES[vista] }, t[0])), t[1](bd)), gaveta];
    }
    return [topo, avisos, h('div', { class: 'corpo' }, h('div', { class: 'titulo' }, 'Jogos'), jogos(bd)), gaveta];
  }

  A.sessao().then(async (s) => {
    if (s && !dados.demo && !lerLocal('pb-manter') && !sessionStorage.getItem('pb-aberta')) { await A.sair(); s = false; }
    dentro = s; if (s) await lerTokens(); desenhar(); }).catch(() => { dentro = false; desenhar(); });
  desenhar();
})();
