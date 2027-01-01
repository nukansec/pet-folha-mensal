# TASKS

Tarefas do fork PET-SD UFG. O histórico do projeto original está no git e no
repositório de origem; o registro desta adaptação está em
[docs/adaptacao-pet-sd.md](docs/adaptacao-pet-sd.md).

## Pendentes

- [ ] Aprovar a identidade visual com a coordenação do GAT antes de divulgar.
- [ ] Login com Google: criar o cliente OAuth no Google Cloud e pôr as variáveis
  na Vercel (passos em `docs/deployment-vercel.md`, seção 3).
- [ ] Cópia no Drive: testar com uma conta real (dados fictícios) depois de configurar o cliente OAuth.
- [ ] Decidir se entram do projeto original (D22 em `docs/adaptacao-pet-sd.md`):
  - preencher a atividade falando (`0141a79`, `3888886`): o navegador envia o áudio
    ao serviço de voz dele (Google ou Apple), então exige mudar a política de
    privacidade e adaptar as regras às modalidades e às datas livres;
  - instalar na tela de início (`1b6b6a0`): no iPhone o app instalado tem
    armazenamento separado do Safari, e a folha pareceria vazia sem o Drive;
  - Next 16.4.6 → 16.5.3, num PR próprio;
  - página de termos de uso (`0abb833`), com texto próprio.

## Concluídas

- [x] Correções e aviso de versão nova trazidos do projeto original, conferido até `eb1eed2` (D22 em `docs/adaptacao-pet-sd.md`) (01/01/2027).
- [x] Login com Google, Fases 2 e 3: cópia mensal no Drive, conflito, "Salvar folha no Drive", menu da conta e página `/privacidade` ([ADR 0004](docs/adr/0004-copia-no-drive.md)) (16/12/2026).
- [x] Login com Google, Fase 1: rotas `/api/google/*` e sessão cifrada no servidor, sem uso pela interface ([ADR 0003](docs/adr/0003-login-google-no-servidor.md)) (02/12/2026).

- [x] Logo oficial do PET-SD/UFG no lugar do selo textual (18/11/2026).
- [x] Prazo do app (dia 19) e modalidades (In Loco, Síncrona, Assíncrona) definidos (18/11/2026).
- [x] Formulário de avaliação ligado ao botão “Avaliar o site”; o programa não tem formulário de registro (18/11/2026).

- [x] Adaptação para o PET-SD (épicos E0–E6 em `docs/adaptacao-pet-sd.md`).
