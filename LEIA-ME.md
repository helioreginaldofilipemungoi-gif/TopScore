# Plataforma de bairro

| Quem | Página | Acesso |
|---|---|---|
| Público | `index.html` | aberto |
| Organizador | `organizador.html#t=...` | só com o link do jogo |
| Administrador | `admin.html` | email e palavra-passe |

As três usam a mesma base de dados. O público não tem ligações para as outras duas.

## 1. Experimentar (modo de demonstração)

Com `config.js` vazio, os dados ficam só no navegador. Na pasta, corre `python3 -m http.server 8000`
e abre `http://localhost:8000/admin.html` e `http://localhost:8000/index.html` em dois separadores.
Gera um link em "Jogos" e usa "Abrir como organizador".

## 2. Ligar ao Supabase (vários telemóveis)

1. Cria um projeto em supabase.com.
2. SQL Editor: cola todo o `supabase.sql` e carrega em Run (uma única vez).
3. Authentication > Users > Add user: cria o teu utilizador de administrador.
4. No SQL Editor, executa as duas linhas comentadas no fim do `supabase.sql`, com o teu email.
5. Copia o URL do projeto e a chave `anon` / `publishable` para `config.js`.
   Nunca uses a chave `service_role` / `secret`.

## 3. Publicar

Envia a pasta inteira para um alojamento de ficheiros estáticos (Netlify, Cloudflare Pages ou GitHub Pages).
Gera os links dos jogos a partir do endereço já publicado, porque o link usa o endereço onde o admin está aberto.

## 4. Testar antes do campeonato

- Dois telemóveis: começa um jogo num e confirma golo e minutos no outro.
- Modo avião no organizador: regista um golo, volta a ligar a rede e confirma que aparece no público.
- Cancela um link e confirma que deixa de funcionar.

## Limites

- Se já executaste o supabase.sql antes desta versão, corre também:
  `alter table public.settings add column about text not null default '' check (length(about) <= 2000), add column liga_n int not null default 0 check (liga_n >= 0), add column liga_voltas int not null default 1 check (liga_voltas in (1,2)), add column grupos_n int not null default 0 check (grupos_n between 0 and 702), add column grupo_tam int not null default 4 check (grupo_tam >= 2), add column grupos_voltas int not null default 1 check (grupos_voltas in (1,2));`
  Se a base já tinha os limites antigos (20 e 6 equipas), corre também: `drop trigger limite_equipas on public.teams; drop function public.limitar_equipas();` e, se já criaste as colunas com limites, `alter table public.settings drop constraint settings_liga_n_check, drop constraint settings_grupos_n_check, drop constraint settings_grupo_tam_check, add check (liga_n >= 0), add check (grupos_n between 0 and 702), add check (grupo_tam >= 2);`
- Competições: "Todos contra todos" e "Grupos", sem limite de equipas (tu defines quantas). São classificações separadas e só se marcam jogos entre equipas da mesma competição e grupo. Em Equipas escolhes quantas equipas, quantas voltas (1 ou 2) e, nos grupos, quantos grupos e quantas equipas por grupo. Com a competição completa, "Criar jogos" gera os cruzamentos por jornada (sem data nem hora; defines a data em Jogos). Só cria os jogos que ainda não existem. Não há fase final entre grupos.
- Entrada do administrador: 3 tentativas erradas bloqueiam o ecrã de entrada durante 15 minutos. Este bloqueio fica no navegador, por isso **não trava um atacante** que use outro navegador ou chame a API. A proteção real é uma palavra-passe longa (mínimo 12 caracteres) e os limites de tentativas do próprio Supabase (Authentication > Rate Limits).

- Sem rede, os lances ficam guardados no telemóvel, mas o organizador **não deve fechar nem recarregar a página**.
- Nomes de jogadores precisam de rede para serem guardados.
- Quem receber o link controla o jogo. Se for reencaminhado, cancela e gera outro.
- O organizador corrige lances, jogadores, suplentes e treinador; os nomes das equipas só o administrador muda.
- Titulares usam os números 1 a 11; suplentes (até 7) usam 12 a 99.
- Plantel e treinador são por equipa, não por jogo: uma alteração também aparece nas formações de jogos antigos.
- Não há registo de substituições.
- Se o administrador e o organizador alterarem o mesmo jogo ao mesmo tempo, vale a primeira alteração que chegar
  ao servidor. O outro aparelho é avisado e perde o que ainda não tinha enviado.
- As multas com nomes de pessoas são públicas. Confirma que o campeonato e os jogadores aceitam isso.
- O registo de contas do público usa email e ainda não dá nenhuma função extra.
- Os avisos de golos só aparecem com a página aberta.
- Plano gratuito do Supabase: o projeto é pausado após 7 dias de pouca atividade.
  https://supabase.com/docs/guides/platform/free-project-pausing
