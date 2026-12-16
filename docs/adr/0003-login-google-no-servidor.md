# ADR 0003: login com Google no servidor, sem banco

- **Data:** 02/12/2026
- **Status:** aceita (Fase 1: só servidor)
- **Referência no projeto original:** `vvvvvdal/pet-folha-mensal`, commits
  `84d38f5` (servidor) e `04ed590` (foto da conta), conferidos contra
  `upstream/main` em `6468c01`. Portado à mão, sem merge; correções futuras de lá
  também vêm à mão.

## Contexto

O app é local-first: perfis, atividades e comprovantes ficam no navegador. Quem
troca de aparelho ou limpa o navegador perde os dados se não tiver feito a
cópia de segurança. O projeto original resolveu isso com login com Google e uma
cópia automática no Google Drive da própria pessoa, em três fases: servidor de
login (Fase 1), sincronização com o Drive (Fase 2) e interface (Fase 3).

O envio ao Drive precisa de um access token do Google. O access token dura cerca
de 1 hora; para não pedir login a cada hora, é preciso guardar o **refresh
token**, que dura até ser revogado. A questão é onde guardá-lo.

Restrições: deploy na Vercel (funções sem estado), sem banco hoje, corpo de
requisição limitado a ~4,5 MB por função (por isso o arquivo vai do navegador
direto para a API do Drive, não passa pelo servidor) e repositório público.

## Decisão

- **Refresh token criptografado num cookie.** O servidor guarda o refresh token,
  o `sub`, o e-mail, o nome e a foto (opcional) num cookie `pet_google`
  `HttpOnly`, `SameSite=Lax`, `Secure` em produção, de 180 dias renovados a cada
  uso, com teto absoluto de 365 dias desde o login (o momento do login vai
  dentro do selo e não muda na renovação). O conteúdo é selado com **AES-256-GCM**: chave derivada por HKDF-SHA256 de
  `GOOGLE_SESSION_SECRET` (mínimo de 32 bytes), IV aleatório de 12 bytes por
  selo, AAD e chave separados por propósito (sessão × fluxo OAuth), validade
  dentro do texto cifrado. Sem o segredo, o login fica desligado (falha fechada).
- **Fluxo de código com PKCE (S256), `state` e `nonce`.** Os três valores ficam
  num segundo cookie selado, `pet_google_oauth`, restrito a `/api/google` e com
  10 minutos de validade, apagado em toda saída do callback. O `state` é
  comparado em tempo constante antes de qualquer outro parâmetro.
- **id_token conferido sem buscar chaves públicas.** Ele chega direto do endpoint
  de token por TLS, então a origem já está garantida (OIDC Core §3.1.3.7);
  conferimos `aud` (e `azp` quando há mais de um público), `iss`, `exp`, `iat` e
  `nonce`. A conta é identificada pelo **`sub`**, nunca pelo e-mail, que pode
  mudar.
- **Rotas** em `src/app/api/google/`: `login` e `callback` (GET), `session`
  (GET, devolve só dados de exibição), `token` e `logout` (só POST, com checagem
  de `Origin` e `Sec-Fetch-Site`; sem nenhum dos dois, recusa). `token` devolve um access token curto ao
  navegador; `invalid_grant` apaga o cookie e responde 401.
- **`redirect_uri` fixo em `GOOGLE_REDIRECT_ORIGIN`.** O projeto original monta
  o `redirect_uri` com a origem da requisição, que vem do cabeçalho `Host` (ou
  `X-Forwarded-Host`) e varia entre os deployments da Vercel. Aqui ele sai só da
  variável: uma origem `https` em produção (sem `localhost`) ou `http` em
  loopback fora de produção, sem caminho nem barra final; valor malformado
  desliga o login. O `login` só começa quando a origem da requisição é essa
  mesma (senão o cookie do fluxo não voltaria no callback) e o `callback`
  recusa um fluxo iniciado com outra origem. Variável em vez de
  `PROGRAM.links.site` para que cada ambiente (produção, computador, testes)
  declare a sua sem mudar código. Os redirecionamentos internos usam
  `Location` relativo.
- **Escopo mínimo:** `openid email profile` e
  `https://www.googleapis.com/auth/drive.file` (só arquivos que o próprio app
  criar no Drive).
- Só `node:crypto` e `fetch`, sem dependência nova.

## Alternativas descartadas

- **Token só no navegador** (Google Identity Services, fluxo implícito ou
  `localStorage`): não há refresh token no fluxo implícito, então a pessoa
  autorizaria de novo a cada hora; guardar um token de longa duração em
  `localStorage` o expõe a qualquer XSS.
- **Banco no servidor** (sessão opaca com o refresh token numa tabela):
  revogação centralizada e cookie pequeno, mas traz infraestrutura, custo e um
  repositório de tokens de terceiros para proteger e responder pela LGPD.
  Desproporcional para um app sem conta própria e sem dados no servidor.

## Consequências

- O servidor continua sem estado e sem dados de registros: só cifra e decifra o
  cookie e conversa com o Google.
- Trocar `GOOGLE_SESSION_SECRET` desconecta todos (os cookies antigos deixam de
  abrir). Não há como revogar remotamente uma sessão específica sem o cookie;
  o `logout` revoga o refresh token no Google. Se a revogação falhar, ele
  responde `revoked: false` e só apaga o cookie; a interface da Fase 3 deve
  avisar a pessoa e apontar a página de permissões da conta Google.
- O cookie carrega o e-mail e o nome cifrados; quem tiver o cookie e o segredo
  lê esses dados, então o segredo fica só nas variáveis da Vercel e no
  `.env.local`.
- URLs de pré-visualização da Vercel não fazem login: o Google não aceita
  curinga em redirecionamento e a lista de origens também as recusa.
- **Nesta fase nada na interface usa as rotas.** O app segue 100% local-first e
  sem login obrigatório.

## Próximas fases

- **Fase 2:** cliente do Drive e sincronização (pasta do app, um arquivo por mês,
  controle de concorrência), reaproveitando a cópia de segurança de
  `src/lib/storage.ts` e `src/lib/attachment-backup.ts`.
- **Fase 3:** interface (entrar/sair, estado da sincronização), página de
  privacidade e decisão sobre o gate de entrada.
