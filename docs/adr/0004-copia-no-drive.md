# ADR 0004: cópia mensal no Google Drive da própria pessoa

- **Data:** 16/12/2026
- **Status:** aceita (Fase 2: sincronização e interface mínima)
- **Depende de:** [ADR 0003](0003-login-google-no-servidor.md) (login no servidor)
- **Referência no projeto original:** `vvvvvdal/pet-folha-mensal`, commits
  `87a38e7` (sincronização e telas) e `6468c01` (salvar a folha no Drive),
  conferidos contra `upstream/main` em `6468c01`. Portado à mão, sem merge:
  bibliotecas adaptadas ao formato deste fork; telas refeitas no visual do
  PET-SD.

## Contexto

Com a Fase 1, a pessoa consegue entrar com o Google e o servidor entrega access
tokens curtos com o escopo `drive.file`. Falta usar isso para o que motivou o
login: não perder a folha ao trocar de aparelho ou limpar o navegador, sem
tornar o login obrigatório e sem criar banco de dados.

Restrições: app local-first (localStorage `_v3` e IndexedDB), formato de cópia
1.3/1.4 já usado por "Salvar cópia" e "Restaurar cópia", folha oficial em .docx
gerada no navegador (`src/lib/docx-export.ts`), comprovação fotográfica
desligada (`features.photoProof`) e repositório público.

## Decisão

- **Um arquivo por mês no Drive da pessoa.** Pasta "PET Folha"
  (`PROGRAM.drive.folderName`) criada pelo app; cada mês é a mesma cópia 1.3 de
  "Salvar cópia", com `appProperties` `{ petFolha: "month", monthKey, profileId }`.
  Com `drive.file`, o app só vê o que criou: não lê nem altera outros arquivos.
  O arquivo vai do navegador direto para a Drive API (multipart até 5 MB,
  resumable acima), sem passar pelo servidor.
- **Estado local por conta em chave nova** (`pet_folha_drive_sync_v1`, por
  `sub`): perfil vinculado, pasta, e por mês `fileId`, `modifiedTime` remoto,
  `dirty` e uma revisão de edição. As chaves `_v3` dos registros **não mudam**,
  então não há migração nem mudança no formato salvo; o perfil também não ganha
  campo novo.
- **Vínculo explícito de um perfil por conta.** O login é pedido pelo menu do
  participante e vincula o perfil aberto. Se a pasta já tem folhas de outro
  perfil, o vínculo é recusado e a pessoa é levada a "Trazer minhas folhas do
  Drive" na entrada: dois perfis na mesma conta poderiam sobrescrever um ao
  outro.
- **Nunca sobrescrever em silêncio.**
  - Toda gravação de um perfil vinculado marca o mês como alterado, mesmo sem
    sessão ou sem conexão; o envio sai 3 s depois, ao voltar a conexão ou ao
    esconder a aba.
  - Ao abrir, meses com dados locais nunca sincronizados entram como alterados
    (viram envio ou conflito, nunca são substituídos).
  - Antes de enviar, o `modifiedTime` do Drive é comparado com o da última
    sincronização; se mudou, abre o conflito. Mês alterado aqui e no Drive
    também vira conflito ao baixar, inclusive se a edição acontecer durante o
    download.
  - No conflito, a pessoa escolhe a versão; a outra é guardada na pasta como
    cópia de conflito (`petFolha: "conflict"`). Duas cópias do mesmo mês no
    Drive param a sincronização daquele mês com um aviso, sem escolher lado.
  - O conteúdo baixado passa pela mesma validação da restauração
    (`inspectUserData`) e só é aceito se for de um mês, do perfil vinculado e do
    mês esperado.
- **Comprovantes só quando existem.** A cópia mensal leva o campo
  `attachments` apenas se houver comprovantes; sem o campo, quem recebe preserva
  os que já tem. Com a comprovação desligada, isso evita que uma lista vazia
  apague comprovantes guardados em outro aparelho.
- **Folha .docx no Drive, separada da cópia.** "Salvar folha no Drive" gera o
  mesmo .docx do download e o envia por upload resumable com
  `petFolha: "sheetDocx"`. Exige o mês sincronizado, reserva o ID do arquivo
  (`generateIds`, guardado em `pet_folha_drive_docx_ids_v1`) para que repetir o
  envio atualize o mesmo arquivo e para se a folha mudar durante o preparo.
  O "modelo em branco" não vai ao Drive.
- **Login opcional.** Com `session.configured = false` (sem as variáveis), nada
  de Google aparece e o app segue igual. Sem login, também.
- **Sair do Google** revoga o refresh token (rota da Fase 1) e mantém a folha no
  navegador; se a revogação não for confirmada, a interface aponta
  `myaccount.google.com/permissions`. Meses ainda não enviados pedem confirmação.
- **Página `/privacidade`** com texto próprio (exigida pela tela de
  consentimento do Google), linkada no rodapé e no cartão de login.
- Só `fetch` na Drive API v3, sem dependência nova.

## O que ficou de fora (e por quê)

- **Gate de login na entrada, "primeira entrada" com vincular/importar e tela de
  conta do celular** do projeto original: o fork mantém o login opcional e a
  entrada atual; a integração mínima cabe no menu do participante e num cartão
  na entrada.
- **Opção "apagar os dados deste aparelho" ao sair:** "Excluir" no cartão do
  perfil já faz isso, com cópia antes.
- **PDF da folha no Drive (pdfmake) e modelo em branco no Drive:** a folha deste
  fork é .docx; o PDF continua pela impressão do navegador.
- **Confirmação de entrega sincronizada:** o fork não tem esse recurso.
- **Edições feitas pelo painel de administração** (renomear perfil ou GAT) não
  marcam meses para envio; a próxima edição do mês leva a identificação nova.

## Consequências

- O servidor continua sem dados de registros; o Drive da pessoa guarda a cópia.
- Funciona entre aparelhos com a mesma conta e o mesmo perfil (mesmo `id`).
  Perfil criado de novo em outro aparelho tem outro `id`: lá, use "Trazer minhas
  folhas do Drive" em vez de criar o perfil.
- Preview da Vercel continua sem login (ADR 0003), então sem cópia no Drive.
- Testes: `scripts/verify-ui.mjs` (estado local e Drive em memória) e
  `tests/e2e/google-sync.spec.ts` (rotas e Drive simulados por `page.route`).
