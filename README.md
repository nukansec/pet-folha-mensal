# PET-SD UFG: Folha de Frequência Mensal

**[Acessar o app](https://pet-sd-folha-mensal.vercel.app)** ·
[Avaliar o site](https://forms.gle/tjpuiFpgJ2Njnx7F7)

Aplicação web para registrar as atividades do mês e gerar o **Registro de
Frequência e Atividades – PET-SD** do PET-Saúde: Informação e Saúde Digital
(PET-SD) da UFG, edição 2025–2027 (Edital Conjunto SEIDIGI/SGTES-MS nº 1/2025).

A folha gerada reproduz o modelo oficial do programa: faixa de logomarcas,
identificação com perfil marcado, oito colunas (Data, Unidade/Local, Atividade
Desenvolvida, Início, Fim, CH, Modalidade e Descrição), total de CH, nota de
prazo, assinaturas e página de instruções, em papel Carta na horizontal.

> Este repositório é um fork adaptado do projeto original feito para o
> PET-Saúde Clima. Veja [Créditos](#créditos).

> **Ferramenta auxiliar, não oficial.** Serve a participantes de qualquer GAT
> do PET-SD UFG. A entrega da folha assinada segue o procedimento do programa e
> da coordenação de cada GAT.

![Capa do app: “Sua folha do mês, pronta para assinar”, com o logo do PET-Saúde e o cartão de exemplo do mês](docs/images/capa_1440.jpg)

## Como usar

1. **Abra o app** em <https://pet-sd-folha-mensal.vercel.app>, no computador ou
   no celular. No primeiro acesso, informe nome, perfil e GAT. Não há senha.
2. **Registre as atividades** do mês. A CH é calculada sozinha e a barra mostra
   quanto falta para as 32 h (16 h síncronas ou In Loco).
3. **Gere a folha** na aba **Folha oficial**: **Imprimir** (também salva em PDF)
   ou, no menu **Salvar e enviar**, **Baixar .docx** e **Assinar no gov.br**.
   Entregue a folha assinada conforme a orientação da coordenação do seu GAT.

**Sem login (padrão).** Tudo fica só neste navegador; nenhum servidor guarda as
atividades. Use **Salvar cópia** (.json) com frequência e **Restaurar cópia**
para continuar em outro aparelho. Limpar os dados do navegador apaga os
registros que não tiverem cópia.

**Com Google (opcional).** No menu com seu nome, seção **Google Drive**, use
**Entrar com Google**:

- cada mês vira um arquivo `.json` na pasta **PET Folha** do seu próprio Drive,
  atualizado sozinho alguns segundos depois de cada mudança;
- na Folha oficial, **Salvar folha no Drive** guarda também a folha em `.docx`
  na mesma pasta;
- a permissão pedida é `drive.file`: o app só enxerga os arquivos que ele mesmo
  criou, nada mais do seu Drive;
- **em outro aparelho**, abra o app e use **Trazer minhas folhas do Drive** na
  tela de entrada, com a mesma conta. Se o mesmo mês mudar nos dois aparelhos,
  o app pergunta qual versão fica e guarda a outra no Drive;
- **para sair**, use **Sair do Google** no menu (a folha continua no navegador).
  Para remover o acesso do app a qualquer momento:
  <https://myaccount.google.com/permissions>.

Detalhes na [política de privacidade](https://pet-sd-folha-mensal.vercel.app/privacidade).

## O que o app faz

![Painel “Minha frequência” com dados fictícios: barra do mês com o trecho síncrono/In Loco, lista de atividades e formulário com preenchimento rápido pelo histórico](docs/images/painel_1440.jpg)

**Registro**
- Cadastro local do participante (nome, perfil e GAT), sem senha. Na entrada,
  cada perfil tem **Abrir**, **Editar** e **Excluir**; o menu com o nome no topo
  é dividido em seções: **Identidade** (editar identificação, trocar
  participante), **Meus dados** (salvar e restaurar cópia), **Google Drive**
  (quando o login está configurado: entrar, conta, estado da cópia, sair do
  Google) e, no fim, **Sair**.
- Atividade com data, início e fim, Unidade/Local, modalidade, atividade
  desenvolvida e descrição. A **data é livre**: cada GAT fecha a folha num dia
  (26 a 25, 20 a 19…), e a atividade fica na folha em que foi lançada
  ([ADR 0002](docs/adr/0002-datas-livres-na-folha.md)).
- **Preenchimento rápido pelo histórico**: as atividades já registradas viram
  opções que preenchem tudo menos a data. **Duplicar** copia uma atividade da
  lista para o formulário.

**Acompanhamento**
- CH exata e meta do mês em visão **Mensal** ou **Semanal**: 32 h no total, com
  o trecho de 16 h **Síncronas/In Loco** em laranja mais escuro.

**Folha oficial**
- Prévia fiel ao modelo do programa: faixa de logomarcas, identificação com o
  perfil marcado, oito colunas, total de CH, nota de prazo, assinaturas e página
  de instruções, em papel Carta na horizontal. Campo vazio sai como "-".
- **Imprimir** (também salva em PDF) é a ação principal; o menu **Salvar e
  enviar** traz **Baixar .docx** preenchido no modelo oficial, **Salvar folha no
  Drive** e **Abrir folha no Drive** (com login) e **Assinar no gov.br**. O
  modelo em branco está disponível em `.docx` e PDF.
- Comprovação fotográfica (fotos e PDFs anexados, impressos nas páginas
  seguintes): **desligada por enquanto** em `PROGRAM.features.photoProof`. O
  código continua pronto para voltar; comprovantes já salvos não são apagados.

**Salvar cópia × Concluir**
- **Salvar cópia** guarda o trabalho para continuar depois, em `.json`, o único
  formato que **Restaurar cópia** lê: a do mês (formato 1.3) e a do perfil
  inteiro (1.4, oferecida antes de excluir).
- **Concluir** fecha o mês: se faltar CH, avisa quanto falta sem impedir; depois
  oferece a cópia, Imprimir e Baixar .docx, e à parte a assinatura no gov.br.
  O botão final "Concluir" encerra a sessão e volta para a tela de entrada
  (sem cópia salva, avisa antes).

## Regras de carga horária (CH)

Fonte: Regimento Interno do PET-SD/UFG e o modelo oficial da ficha. Resumo em
[docs/regimento-pet.md](docs/regimento-pet.md).

- **CH = duração exata** entre início e fim, em minutos, sem arredondar:
  16:30–18:00 = `1h30`; 11:00–13:00 = `2h`; 18:00–19:00 = `1h`.
- Fim antes do início = a atividade **passou da meia-noite** e conta inteira no
  dia em que começou: 23:00–03:00 = `4h`. Vale até 12 h (um plantão das 19h às
  7h); acima disso, ou com fim igual ao início, o app pede para conferir.
- O total do mês soma minutos e aparece como `34 horas` ou `33h30`.
- Mínimo de **32 h no mês**, das quais **16 h em atividades Síncronas ou In
  Loco**; o excedente **não** passa para o mês seguinte. A barra do mês mostra o
  trecho síncrono em laranja mais escuro, com uma marca nas 16 h.
- Modalidades: **Interação em tempo real (In Loco)**, **Interação em tempo real
  (Síncrona)** e **Assíncrona**. O formulário começa em Síncrona.
- Atividades presenciais e in loco exigem registro fotográfico.
- Dados do programa (meta, modalidades que contam como síncronas, prazo) ficam
  em [`src/config/program.ts`](src/config/program.ts).
- Prazo: entregar a folha assinada ao coordenador do GAT **até o dia 19**
  (informado em 16/11/2026); é o prazo que o app exibe. A nota no rodapé da
  folha reproduz o texto do modelo oficial (1º dia útil do mês seguinte). Ver
  [docs/adaptacao-pet-sd.md](docs/adaptacao-pet-sd.md), decisão D6.

## Como rodar

Requisitos: Node.js 22 (veja `.nvmrc`) e npm.

```bash
npm ci
npm run dev        # http://localhost:5000
```

| Script | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento na porta 5000 |
| `npm run build` / `npm start` | build de produção e servidor na porta 5000 |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test:ui` | testes unitários (Node test runner, sem navegador) |
| `npm run test:contrast` | contraste WCAG AA dos pares de cor dos temas claro e escuro |
| `npm run test:e2e` | testes de navegador (Playwright, desktop e celular) |

Antes do primeiro `test:e2e`: `npx playwright install chromium`.

## Privacidade

Política completa: [/privacidade](https://pet-sd-folha-mensal.vercel.app/privacidade)
(contato: petsaudedigital.ufg.gat1@gmail.com).

- **Local-first.** Perfis, atividades e configurações ficam no `localStorage` do
  navegador; os comprovantes ficam no IndexedDB. Sem login, nada disso é enviado
  a um servidor. Quem usa o mesmo navegador pode abrir os perfis salvos nele.
- **Cópia no Drive (opcional).** Com o login Google, os meses vão do navegador
  direto para a pasta **PET Folha** do Drive da própria pessoa (escopo
  `drive.file`). O servidor não tem banco de dados: as rotas `/api/google/*` só
  fazem o login e renovam o acesso, guardando a chave de renovação num cookie
  cifrado (AES-256-GCM) do próprio navegador
  ([ADR 0003](docs/adr/0003-login-google-no-servidor.md),
  [ADR 0004](docs/adr/0004-copia-no-drive.md)).
- A rota `/api/admin/session` protege o painel local de configurações com uma
  frase de acesso; ela não recebe registros de frequência.
- O app usa o Vercel Analytics (sem cookies) para métricas agregadas de acesso;
  ele só é carregado no build da Vercel.
- Este repositório é público: exemplos, testes e capturas usam apenas dados
  fictícios. Nunca versione dados reais de participantes ou de pacientes.

## Configuração do programa

Tudo o que identifica o programa (nome, edital, instituições, GATs, perfis,
modalidades, meta, prazo, links e textos da folha) fica em
[`src/config/program.ts`](src/config/program.ts). O motivo e o custo dessa
escolha estão em [docs/adr/0001-config-central-do-programa.md](docs/adr/0001-config-central-do-programa.md).

Links: `feedbackForm` aponta para o formulário de avaliação do PET-SD (botão
“Avaliar o site” no rodapé); `activityForm` fica vazio de propósito, porque o
programa não tem formulário de registro de atividades (link vazio = botão
oculto). Logo e ícones são gerados do PNG oficial por
`scripts/brand/gerar-marca.py` (o original não entra no repositório). Os PNGs
saem em paleta de 256 cores, sem diferença visível; a faixa de logos da ficha,
que vem do modelo oficial, é recomprimida por `scripts/brand/otimizar_png.py`.

## Deploy na Vercel

O app funciona sem variáveis de ambiente. O login com Google e a cópia no Drive
só aparecem com `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
`GOOGLE_SESSION_SECRET` e `GOOGLE_REDIRECT_ORIGIN` configuradas (passo a passo,
inclusive a publicação da tela de consentimento, em
[docs/deployment-vercel.md](docs/deployment-vercel.md)). O painel de
configurações locais só abre depois de configurar, no projeto da Vercel
(Settings → Environment Variables):

- `ADMIN_PIN_HASH`: hash SHA-256, em hexadecimal, de uma frase longa de acesso.
- `ADMIN_SESSION_SECRET`: segredo aleatório com pelo menos 32 caracteres.

Para gerar os valores sem gravá-los no repositório:

```bash
printf %s 'UMA FRASE LONGA E EXCLUSIVA' | sha256sum   # valor de ADMIN_PIN_HASH
openssl rand -hex 32                                    # valor de ADMIN_SESSION_SECRET
```

Não use o prefixo `NEXT_PUBLIC_` (exporia o valor no navegador). Detalhes em
[docs/deployment-vercel.md](docs/deployment-vercel.md).

## Documentação

- [docs/architecture.md](docs/architecture.md): arquitetura, modelo de dados e armazenamento.
- [docs/adr/](docs/adr/): decisões de arquitetura ([0001](docs/adr/0001-config-central-do-programa.md)
  config central do programa; [0002](docs/adr/0002-datas-livres-na-folha.md) datas livres na folha;
  [0003](docs/adr/0003-login-google-no-servidor.md) login com Google no servidor;
  [0004](docs/adr/0004-copia-no-drive.md) cópia no Drive).
- [docs/regimento-pet.md](docs/regimento-pet.md): resumo do Regimento Interno do PET-SD/UFG.
- [docs/adaptacao-pet-sd.md](docs/adaptacao-pet-sd.md): registro da adaptação, decisões e pendências.
- [docs/ui-ux.md](docs/ui-ux.md) e [docs/design-pet-sd.md](docs/design-pet-sd.md): telas, paleta, logo e folha oficial.
- [docs/auditoria-mobile.md](docs/auditoria-mobile.md): auditoria no celular e propostas de melhoria.
- [docs/deployment-vercel.md](docs/deployment-vercel.md): deploy e variáveis de ambiente.
- [CONTRIBUTING.md](CONTRIBUTING.md): fluxo de Git, commits e verificações.

## Créditos

Adaptação para o PET-SD UFG por
[Brunno Bernardes](https://www.linkedin.com/in/brunnobernardes/), a partir do
[projeto original](https://github.com/vvvvvdal/pet-folha-mensal) criado para o
PET-Saúde Clima UFG por [Felipe Gonçalves Vidal](https://www.linkedin.com/in/vvvvvdal/)
e [Robert Francisco Taveira](https://www.linkedin.com/in/robert-taveira/). A
arquitetura local-first, a cópia de segurança, os comprovantes e a base da
interface vêm do trabalho deles; esta versão adapta regras, cadastro, folha,
paleta e marca ao PET-SD.

## Licença

[MIT](LICENSE). O aviso de copyright original foi mantido.
