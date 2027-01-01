# Deploy na Vercel

O app é um projeto Next.js sem banco de dados. A Vercel detecta o framework e
roda `npm run build`; não há outra infraestrutura.

## 1. Criar o projeto

1. Faça push da branch e abra o PR para a `main` do fork; confira o CI
   (`.github/workflows/ci.yml`: lint, test:ui, test:contrast, build, typecheck e e2e).
2. Em [vercel.com/new](https://vercel.com/new), importe o repositório do fork.
3. Configuração detectada: Framework `Next.js`, Root Directory `./`, Build
   Command `next build`. A versão do Node vem de `package.json` (`22.x`).
4. Configure as variáveis abaixo e clique em **Deploy**. Pushes na `main`
   publicam em produção; PRs ganham URLs de pré-visualização.

Pela CLI, opcionalmente: `npx vercel` (pré-visualização) e `npx vercel --prod`.

## 2. Variáveis de ambiente

O app abre sem variáveis. `ADMIN_*` liberam o **painel de configurações locais**
(GATs, perfis e modelos); sem elas, o painel fica fechado.

| Variável | Para quê |
|---|---|
| `ADMIN_PIN_HASH` | hash SHA-256 (hexadecimal) da frase de acesso ao painel; lido só no servidor |
| `ADMIN_SESSION_SECRET` | segredo aleatório (mínimo de 32 caracteres) que assina a sessão de 8 horas |

Gere os valores no seu terminal, sem gravá-los em arquivo versionado:

```bash
printf %s 'UMA FRASE LONGA E EXCLUSIVA' | sha256sum   # ADMIN_PIN_HASH (só o hexadecimal)
openssl rand -hex 32                                    # ADMIN_SESSION_SECRET
```

- Não use o prefixo `NEXT_PUBLIC_`: ele colocaria o valor no JavaScript enviado
  ao navegador.
- Para desenvolvimento local, copie `.env.example` para `.env.local` e preencha;
  `.env*` está no `.gitignore`.
- As variáveis do login com Google estão na seção 3.
- O aviso de versão nova usa `VERCEL_GIT_COMMIT_SHA`, que a Vercel preenche
  quando as variáveis de sistema estão expostas ao projeto. Sem ela, a versão
  vale `dev` e o aviso não aparece.

## 3. Login com Google

O login com Google liga a cópia opcional de cada mês no Drive da própria pessoa
(menu do participante → Entrar com Google) e o botão "Salvar folha no Drive".
Sem as quatro variáveis, o login fica desligado, a interface não mostra nada de
Google e o app funciona igual. Decisão e desenho:
[ADR 0003](adr/0003-login-google-no-servidor.md) (servidor) e
[ADR 0004](adr/0004-copia-no-drive.md) (cópia no Drive).

### 3.1 Google Cloud

1. Em [console.cloud.google.com](https://console.cloud.google.com), crie um
   projeto para o app.
2. **APIs e serviços → Biblioteca:** ative a **Google Drive API**.
3. **Tela de consentimento OAuth** (Google Auth Platform): tipo **Externo**; nome
   do app, e-mail de suporte, página inicial (o endereço de produção), link da
   **política de privacidade** (`https://pet-sd-folha-mensal.vercel.app/privacidade`)
   e contato do desenvolvedor. Escopos: `openid`, `.../auth/userinfo.email`,
   `.../auth/userinfo.profile` e `.../auth/drive.file`. Enquanto estiver em
   **Teste**, só os usuários de teste cadastrados entram e o refresh token vence
   em 7 dias; para uso real, publique (**Em produção**).

   **Publicar para todos os membros do PET-SD:** em **Público-alvo**, use
   **Publicar app**. Os escopos pedidos não são sensíveis (`drive.file` é o
   escopo de Drive recomendado pelo Google), então o app não passa pela
   verificação de escopos (o Google pode pedir a verificação da marca se você
   quiser exibir o logotipo na tela de consentimento). Antes de
   publicar, confira que `/privacidade` está no ar e que o e-mail de contato da
   política (`PROGRAM.links.privacyContact`) é o mesmo informado no Google.
4. **Credenciais → Criar credenciais → ID do cliente OAuth**, tipo
   **Aplicativo da Web**. Em **URIs de redirecionamento autorizados**:
   - `https://pet-sd-folha-mensal.vercel.app/api/google/callback` (produção);
   - `http://localhost:5000/api/google/callback` (desenvolvimento, `npm run dev`).

   Não é preciso preencher "Origens JavaScript autorizadas". O servidor monta o
   `redirect_uri` só a partir de `GOOGLE_REDIRECT_ORIGIN`, nunca do cabeçalho
   `Host` da requisição, e só inicia o login quando a pessoa está nessa mesma
   origem. URLs de pré-visualização da Vercel não fazem login (o app segue
   funcionando sem ele).
5. Copie o **ID do cliente** e a **chave secreta do cliente**.

### 3.2 Variáveis

| Variável | Para quê |
|---|---|
| `GOOGLE_CLIENT_ID` | ID do cliente OAuth (Aplicativo da Web) |
| `GOOGLE_CLIENT_SECRET` | chave secreta do mesmo cliente; só no servidor |
| `GOOGLE_SESSION_SECRET` | segredo aleatório (mínimo de 32 bytes) que cifra o cookie de sessão |
| `GOOGLE_REDIRECT_ORIGIN` | origem única do `redirect_uri`, sem barra final: `https://pet-sd-folha-mensal.vercel.app` em produção, `http://localhost:5000` no computador. Em produção só aceita `https` e recusa `localhost`; valor malformado desliga o login |

```bash
openssl rand -hex 32    # GOOGLE_SESSION_SECRET
```

- Na Vercel: **Settings → Environment Variables**, só em **Production** (não em
  Preview), marcando `GOOGLE_CLIENT_SECRET` e `GOOGLE_SESSION_SECRET` como
  **Sensitive**. Faça um novo deploy depois de salvar.
- Use valores de `GOOGLE_SESSION_SECRET` diferentes em produção e no computador.
- No computador: no `.env.local`, nunca no `.env.example`.
- Trocar `GOOGLE_SESSION_SECRET` desconecta todo mundo; trocar a chave secreta do
  cliente invalida os refresh tokens emitidos com ela.
- Ao trocar o domínio de produção (seção 4), troque também
  `GOOGLE_REDIRECT_ORIGIN` e o URI cadastrado no Google.
- Teste local: `npm run dev`, abra `http://localhost:5000` (com `localhost`, não
  `127.0.0.1`, para bater com a variável), abra um perfil e use **Entrar com
  Google** no menu do participante. Na volta, o status "Salvo no Drive" aparece
  ao lado de "Salvar cópia" e a pasta **PET Folha** surge no seu Drive. Use
  dados fictícios.

## 4. Endereço

Produção: **https://pet-sd-folha-mensal.vercel.app**. O endereço anterior
(`pet-folha-mensal-three.vercel.app`, endereço antigo) foi trocado em
18/11/2026 no painel da Vercel, em **Settings → Domains**: o novo domínio entrou
como principal e o antigo ficou com **redirect 308** (permanente) para ele, então
links antigos continuam funcionando. No código, o endereço fica só em
`PROGRAM.links.site` (`src/config/program.ts`), que alimenta o `metadataBase` de
`src/app/layout.tsx` (URLs absolutas do Open Graph e da imagem de
compartilhamento). Ao trocar de novo: atualizar o domínio na Vercel e esse
campo; `npm run test:ui` falha se outro arquivo de `src/` tiver um `vercel.app`.

## 5. Analytics

`<Analytics />` (`@vercel/analytics`) está em `src/app/layout.tsx`. Para ver os
dados, ative **Analytics** no painel do projeto na Vercel. A coleta é agregada e
sem cookies.

## 6. Impressão

A folha é gerada no navegador do participante (`@page { size: letter landscape }`),
sem funções serverless nem navegador no servidor.

## 7. Antes de divulgar

- Conferir o CI verde no PR e a pré-visualização da Vercel.
- Aprovar a identidade visual (logo, cores, faixa de logos) com a coordenação
  do GAT, como pede o regimento.
