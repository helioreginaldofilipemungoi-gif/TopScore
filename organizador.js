'use strict';
(() => {
  const raiz = document.getElementById('app');
  const token = new URLSearchParams(location.hash.slice(1)).get('t');
  if (!token) {
    montar(raiz, () => [h('div', { class: 'topo' }, h('span', { class: 'titulo' }, 'Organizador')),
      h('div', { class: 'corpo' }, 'Para controlar um jogo, abre o link que o administrador te enviou.')]);
    return;
  }
  const dados = criarDados('organizador');
  let controlo = null;
  const fonte = acompanhar(dados, () => { if (controlo) { controlo.desenhar(); controlo.receber(); } });
  controlo = controloJogo(raiz, {
    dados, fonte, admin: false, chave: 'pb-jogo-' + token,
    adaptador: {
      ler: () => dados.org.ler(token),
      guardar: (estado, base) => dados.org.guardar(token, estado, base),
      jogador: (equipa, n, nome) => dados.org.jogador(token, equipa, n, nome),
      apagarSuplente: (equipa, n) => dados.org.apagarSuplente(token, equipa, n),
      treinador: (equipa, nome) => dados.org.treinador(token, equipa, nome)
    }
  });
  window.addEventListener('hashchange', () => location.reload());
})();
