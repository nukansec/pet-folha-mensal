# TASKS

Tarefas do fork PET-SD UFG. O histórico do projeto original está no git e no
repositório de origem; o registro desta adaptação está em
[docs/adaptacao-pet-sd.md](docs/adaptacao-pet-sd.md).

## Pendentes

- [ ] Aprovar a identidade visual com a coordenação do GAT antes de divulgar.
- [ ] Login com Google: criar o cliente OAuth no Google Cloud e pôr as variáveis
  na Vercel (passos em `docs/deployment-vercel.md`, seção 3).
- [ ] Login com Google, Fase 2: sincronização com o Drive (`drive-sync.ts`).
- [ ] Login com Google, Fase 3: interface (entrar/sair, estado da cópia, página de privacidade).

## Concluídas

- [x] Login com Google, Fase 1: rotas `/api/google/*` e sessão cifrada no servidor, sem uso pela interface ([ADR 0003](docs/adr/0003-login-google-no-servidor.md)) (02/12/2026).

- [x] Logo oficial do PET-SD/UFG no lugar do selo textual (18/11/2026).
- [x] Prazo do app (dia 19) e modalidades (In Loco, Síncrona, Assíncrona) definidos (18/11/2026).
- [x] Formulário de avaliação ligado ao botão “Avaliar o site”; o programa não tem formulário de registro (18/11/2026).

- [x] Adaptação para o PET-SD (épicos E0–E6 em `docs/adaptacao-pet-sd.md`).
