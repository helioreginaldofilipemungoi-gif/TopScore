'use strict';
// Controlo de um jogo. Usado pelo organizador (por link) e pelo administrador (correções).
// Tudo é gravado primeiro no telemóvel e enviado quando houver rede.

function controloJogo(raiz, { dados, fonte, adaptador, admin, chave, sair }) {
  const CAMPOS = ['status', 'base_ms', 'since_ms', 'events'];
  const estadoDe = (m) => Object.fromEntries(CAMPOS.map((k) => [k, m[k]]));
  const igual = (a, b) => estavel(estadoDe(a)) === estavel(estadoDe(b));
  const guardado = lerLocal(chave) || {};
  let jogo = guardado.jogo || null, sujo = !!guardado.sujo, tentativas = guardado.tentativas || [];
  let historico = [], folha = null, editar = null, aviso = '', semRede = false, invalido = false, aEnviar = false, rev = 0, ativo = true;

  const persistir = () => guardarLocal(chave, { jogo, sujo, tentativas });
  const desenhar = () => { if (ativo) montar(raiz, ecra); };

  async function enviar() {
    if (aEnviar || !sujo || !jogo || invalido) return;
    aEnviar = true;
    const meu = rev, estado = estadoDe(jogo);
    tentativas = tentativas.concat([estado]).slice(-10); persistir();
    let repetir = false;
    try {
      const r = await adaptador.guardar(estado, jogo.version);
      semRede = false;
      if (r.ok) {
        jogo.version = r.jogo.version; tentativas = [];
        if (meu === rev) sujo = false; else repetir = true;
      } else if (r.motivo === 'link') {
        invalido = true;
      } else if (igual(r.jogo, jogo)) {
        jogo = r.jogo; sujo = false; tentativas = [];
      } else if (r.jogo.status !== 'fim' && tentativas.some((t) => igual(t, r.jogo))) {
        // Um envio anterior chegou, mas a resposta perdeu-se.
        jogo.version = r.jogo.version; repetir = true;
      } else {
        jogo = r.jogo; sujo = false; tentativas = []; historico = []; folha = null; editar = null;
        aviso = 'O jogo foi alterado noutro aparelho. Confirma os últimos lances.';
      }
    } catch (e) { semRede = true; }
    aEnviar = false; persistir(); desenhar();
    if (repetir) enviar();
  }

  async function receber() {
    if (sujo || aEnviar) return enviar();
    const meu = rev;
    try {
      const m = await adaptador.ler();
      if (meu !== rev || sujo) return;
      const antes = estavel([jogo, invalido, semRede]);
      semRede = false; invalido = !m;
      if (m && (!jogo || m.version >= jogo.version)) {
        if (jogo && m.version > jogo.version) historico = [];
        jogo = m; persistir();
      }
      if (estavel([jogo, invalido, semRede]) !== antes) desenhar();
    } catch (e) { if (!semRede) { semRede = true; desenhar(); } }
  }

  function mudar(novo) {
    Object.assign(jogo, novo); sujo = true; rev++; aviso = ''; folha = null;
    persistir(); desenhar(); enviar();
  }
  function segundosAmarelos(lances) {
    const vistos = {}, saida = [];
    for (const e of lances.filter((x) => !x.second)) {
      saida.push(e);
      if (e.type !== 'yellow' || !e.player) continue;
      const k = e.team + e.player;
      vistos[k] = (vistos[k] || 0) + 1;
      if (vistos[k] === 2) saida.push({ id: e.id + '-r', min: e.min, type: 'red', team: e.team, player: e.player, assist: null, second: true });
    }
    return saida;
  }
  function lances(novos) { historico.push(jogo.events); mudar({ events: segundosAmarelos(novos) }); }
  function juntar(e) {
    const min = Math.floor(decorrido(jogo, dados.agora()) / 60000) + 1;
    lances(jogo.events.concat([{ id: aleatorio(10), min, assist: null, ...e }]));
  }
  function avancar() {
    const t = Math.round(dados.agora());
    if (jogo.status === 'pre') mudar({ status: 'p1', since_ms: t });
    else if (jogo.status === 'p1') mudar({ status: 'int', base_ms: decorrido(jogo, t), since_ms: null });
    else if (jogo.status === 'int') mudar({ status: 'p2', since_ms: t });
    else { folha = { tipo: 'fim' }; desenhar(); }
  }
  const abrir = (f) => () => { folha = f; desenhar(); };
  const expulso = (lado, n) => jogo.events.some((e) => e.type === 'red' && e.team === lado && e.player === n);

  function janela(bd) {
    const f = folha, nome = f.lado ? nomeEquipa(bd, idEquipa(jogo, f.lado)) : '';
    let titulo = '', numeros = [], opcoes = [];
    const grelha = (lado, menos, escolher) => numerosEquipa(bd, idEquipa(jogo, lado)).filter((n) => n !== menos && !expulso(lado, n))
      .map((n) => h('button', { class: 'forte', onclick: () => escolher(n) }, n));
    if (f.tipo === 'marcador') {
      const seguir = (n) => abrir({ tipo: 'assist', lado: f.lado, n })();
      titulo = 'Quem marcou? ' + nome;
      numeros = grelha(f.lado, null, seguir);
      opcoes = [['Não sei quem marcou', () => seguir(null)], ['Auto-golo do adversário', abrir({ tipo: 'auto', lado: f.lado })]];
    } else if (f.tipo === 'assist') {
      const gravar = (a) => juntar({ type: 'goal', team: f.lado, player: f.n, assist: a });
      titulo = 'Quem fez a assistência? ' + nome;
      numeros = grelha(f.lado, f.n, gravar);
      opcoes = [['Sem assistência ou não sei', () => gravar(null)]];
    } else if (f.tipo === 'auto') {
      const gravar = (n) => juntar({ type: 'goal', team: f.lado, player: n, own: true });
      titulo = 'Auto-golo de quem? ' + nomeEquipa(bd, idEquipa(jogo, outro(f.lado)));
      numeros = grelha(outro(f.lado), null, gravar);
      opcoes = [['Não sei', () => gravar(null)]];
    } else if (f.tipo === 'fim') {
      titulo = admin ? 'Terminar o jogo?' : 'Terminar o jogo? Depois disto só o administrador corrige.';
      opcoes = [['Sim, terminar', () => mudar({ status: 'fim', base_ms: decorrido(jogo, dados.agora()), since_ms: null })]];
    } else {
      titulo = (f.tipo === 'yellow' ? 'Cartão amarelo: ' : 'Cartão vermelho: ') + nome;
      const gravar = (n) => juntar({ type: f.tipo, team: f.lado, player: n });
      numeros = grelha(f.lado, null, gravar);
      opcoes = [['Não sei o número', () => gravar(null)]];
    }
    return h('div', { class: 'fundo' }, h('div', { class: 'folha' },
      h('div', { class: 'titulo' }, titulo),
      numeros.length ? h('div', { class: 'quatro' }, numeros) : null,
      opcoes.map((o) => h('button', { class: 'primario', onclick: o[1] }, o[0])),
      h('button', { onclick: abrir(null) }, 'Cancelar')));
  }

  function formulario(bd) {
    const f = editar.form;
    const por = (m) => { Object.assign(f, m); desenhar(); };
    const numeros = (campo, menos, lado) => h('div', { class: 'quatro' }, [null].concat(numerosEquipa(bd, idEquipa(jogo, lado))).filter((n) => n === null || n !== menos)
      .map((n) => h('button', { 'aria-pressed': String((f[campo] || null) === n), onclick: () =>
        por(campo === 'player' && n && n === f.assist ? { player: n, assist: null } : { [campo]: n }) }, n === null ? '?' : n)));
    const ladoJogador = f.own ? outro(f.team) : f.team;
    return [
      h('div', { class: 'seccao' }, descrever(bd, jogo, f).titulo),
      h('label', {}, 'Minuto', h('input', { type: 'number', min: 1, max: 130, value: f.min, 'data-k': 'min', oninput: (e) => { f.min = e.target.value; } })),
      h('div', { class: 'seccao' }, (f.type === 'goal' ? 'Marcador' : 'Jogador') + ' (' + nomeEquipa(bd, idEquipa(jogo, ladoJogador)) + ')'),
      numeros('player', null, ladoJogador),
      f.type === 'goal' && !f.own ? [h('div', { class: 'seccao' }, 'Assistência (? = nenhuma)'), numeros('assist', f.player, f.team)] : null,
      f.type === 'goal' ? h('button', { class: 'perigo', onclick: () => por({ annulled: !f.annulled }) }, f.annulled ? 'Repor golo como válido' : 'Marcar como anulado') : null,
      h('button', { class: 'primario', onclick: () => {
        const min = Math.min(130, Math.max(1, parseInt(f.min, 10) || 1));
        editar.form = null;
        lances(jogo.events.map((e) => (e.id === f.id ? { ...f, min, edited: true } : e)).sort((a, b) => a.min - b.min));
      } }, 'Guardar'),
      h('button', { class: 'vermelho', onclick: () => {
        if (editar.confirmar !== f.id) { editar.confirmar = f.id; return desenhar(); }
        editar.form = null; editar.confirmar = null;
        lances(jogo.events.filter((e) => e.id !== f.id));
      } }, editar.confirmar === f.id ? 'Confirmar: apagar lance' : 'Apagar lance'),
      h('button', { onclick: () => { editar.form = null; desenhar(); } }, 'Cancelar')
    ];
  }

  function ecraEditar(bd) {
    const separador = (id, texto) => h('button', { 'aria-pressed': String(editar.aba === id), onclick: () => { editar.aba = id; editar.form = null; desenhar(); } }, texto);
    let corpo;
    if (editar.aba === 'jogadores') {
      const gravar = async (acao) => {
        try { await acao(); aviso = ''; await fonte.atualizar(); desenhar(); return true; }
        catch (x) { aviso = 'Não foi guardado. Verifica a rede e tenta de novo.'; desenhar(); return false; }
      };
      corpo = ['A', 'B'].map((lado) => [h('div', { class: 'seccao' }, nomeEquipa(bd, idEquipa(jogo, lado))),
        editorPlantel(bd, idEquipa(jogo, lado), {
          jogador: (e, n, nome) => gravar(() => adaptador.jogador(e, n, nome)),
          apagar: (e, n) => gravar(() => adaptador.apagarSuplente(e, n)),
          mudarTreinador: (e, nome) => gravar(() => adaptador.treinador(e, nome)),
          redesenhar: desenhar,
          avisar: (m) => { aviso = m; desenhar(); window.scrollTo(0, 0); }
        })]);
    } else if (editar.form) {
      corpo = formulario(bd);
    } else {
      corpo = [h('div', { class: 'sub' }, jogo.events.length ? 'Toca num lance para o corrigir.' : 'Ainda não há lances.'),
        jogo.events.slice().reverse().map((e) => {
          const d = descrever(bd, jogo, e);
          return h('button', { class: 'cartao', disabled: !!e.second, onclick: () => { editar.form = { ...e }; desenhar(); } }, e.min + "' · " + d.titulo + ' · ' + d.detalhe);
        })];
    }
    return [h('div', { class: 'topo' }, h('div', { class: 'linha' }, seta(() => { editar = null; desenhar(); }, 'Voltar ao jogo'), h('span', { class: 'titulo' }, 'Editar'))),
      aviso ? h('div', { class: 'aviso' }, aviso) : null,
      h('div', { class: 'duas corpo' }, separador('lances', 'Lances'), separador('jogadores', 'Jogadores')),
      h('div', { class: 'corpo' }, corpo)];
  }

  function ecra() {
    const bd = fonte.bd;
    const cabeca = (titulo) => h('div', { class: 'topo' }, h('div', { class: 'linha' }, sair ? seta(sair) : null, h('span', { class: 'titulo' }, titulo)));
    if (invalido) return [cabeca('Link sem acesso'), h('div', { class: 'corpo' }, 'Este link foi cancelado ou não existe. Pede um novo ao administrador.',
      sujo ? h('div', { class: 'erro' }, 'Há lances neste telemóvel que não foram enviados. Faz uma captura do ecrã e envia ao administrador.') : null,
      sujo && bd ? jogo.events.map((e) => { const d = descrever(bd, jogo, e); return h('div', { class: 'cartao' }, e.min + "' · " + d.titulo + ' · ' + d.detalhe); }) : null)];
    if (!jogo || !bd) return [cabeca('A carregar'), h('div', { class: 'corpo' }, semRede || fonte.semRede ? 'Sem rede. Liga os dados móveis e espera.' : 'Um momento.')];
    if (editar) return ecraEditar(bd);
    const terminado = jogo.status === 'fim', parado = !aDecorrer(jogo) && !(admin && terminado);
    const nome = (lado) => nomeEquipa(bd, idEquipa(jogo, lado));
    const ligacao = sujo ? (semRede ? 'Sem rede: guardado no telemóvel, ainda por enviar' : 'A enviar') : (semRede ? 'Sem rede' : 'Enviado');
    return [
      h('div', { class: 'topo' },
        h('div', { class: 'linha' }, sair ? seta(sair) : null, h('span', { class: 'cresce' }, 'Jornada ' + jogo.round), h('b', {}, ESTADOS[jogo.status])),
        h('div', { class: 'placar grande' }, h('span', {}, nome('A')), h('span', { class: 'res' }, golos(jogo, 'A') + ' - ' + golos(jogo, 'B')), h('span', {}, nome('B'))),
        h('div', { class: 'centro titulo', 'data-relogio': true }, relogio(decorrido(jogo, dados.agora())))),
      h('div', { class: sujo || semRede ? 'aviso' : 'sub centro', role: 'status' }, ligacao),
      dados.demo ? h('div', { class: 'aviso' }, 'Demonstração: só sincroniza neste navegador.') : null,
      aviso ? h('div', { class: 'erro' }, aviso) : null,
      h('div', { class: 'corpo' },
        h('button', { class: 'primario', disabled: terminado, onclick: avancar },
          { pre: 'Começar jogo', p1: 'Intervalo', int: 'Começar 2ª parte', p2: 'Terminar jogo', fim: 'Jogo terminado' }[jogo.status]),
        terminado && !admin ? null : h('div', { class: 'duas' }, ['A', 'B'].map((lado) => h('div', { class: 'corpo', style: 'padding:0' },
          h('div', { class: 'forte centro' }, nome(lado)),
          h('button', { class: 'golo', disabled: parado, onclick: abrir({ tipo: 'marcador', lado }) }, 'Golo'),
          h('div', { class: 'duas' },
            h('button', { class: 'amarelo', disabled: parado, onclick: abrir({ tipo: 'yellow', lado }) }, 'Amarelo'),
            h('button', { class: 'vermelho', disabled: parado, onclick: abrir({ tipo: 'red', lado }) }, 'Vermelho')),
          h('button', { class: 'perigo', disabled: golos(jogo, lado) === 0, onclick: () => {
            const g = jogo.events.filter((e) => e.type === 'goal' && e.team === lado && !e.annulled).pop();
            lances(jogo.events.map((e) => (e.id === g.id ? { ...e, annulled: true } : e)));
          } }, 'Golo anulado')))),
        h('div', { class: 'linha' }, h('span', { class: 'cresce forte' }, 'Lances'),
          terminado && !admin ? null : [
            h('button', { class: 'escuro', onclick: () => { editar = { aba: 'lances', form: null }; desenhar(); } }, 'Editar'),
            h('button', { disabled: !historico.length, onclick: () => mudar({ events: historico.pop() }) }, 'Desfazer último')]),
        jogo.events.length ? null : h('div', { class: 'sub' }, 'Sem lances.'),
        jogo.events.slice().reverse().map((e) => {
          const d = descrever(bd, jogo, e);
          return h('div', { class: 'cartao' }, h('span', { class: e.annulled ? 'forte riscado' : 'forte' }, e.min + "' · " + d.titulo), h('span', { class: 'sub' }, d.detalhe));
        })),
      folha ? janela(bd) : null
    ];
  }

  const t1 = setInterval(() => {
    const el = raiz.querySelector('[data-relogio]');
    if (el && jogo) el.textContent = relogio(decorrido(jogo, dados.agora()));
  }, 250);
  const t2 = setInterval(receber, 5000);
  const naRede = () => receber();
  window.addEventListener('online', naRede);
  desenhar(); receber();
  return {
    desenhar, receber,
    fechar() { ativo = false; clearInterval(t1); clearInterval(t2); window.removeEventListener('online', naRede); }
  };
}
