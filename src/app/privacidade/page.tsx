import type { Metadata } from "next";
import Link from "next/link";
import { PROGRAM } from "@/config/program";

const appName = `${PROGRAM.acronym} ${PROGRAM.campus}: Folha de Frequência Mensal`;

export const metadata: Metadata = {
  title: `Privacidade · ${PROGRAM.acronym} ${PROGRAM.campus}`,
  description: `Como a Folha de Frequência Mensal do ${PROGRAM.acronym} usa seus dados, a conta Google e o Google Drive.`,
};

/**
 * Política de privacidade do app (exigida pelo Google para a tela de
 * consentimento OAuth). Texto próprio do PET-SD; dados do programa vêm de
 * PROGRAM (ADR 0001).
 */
export default function PrivacyPage() {
  const folder = PROGRAM.drive.folderName;
  return (
    <main className="privacy-page" id="conteudo">
      <article>
        <p>
          <Link href="/">← Voltar à folha</Link>
        </p>
        <h1>Privacidade</h1>
        <p className="access-hint">Atualizada em 16 de dezembro de 2026.</p>

        <p>
          A {appName} ajuda participantes do {PROGRAM.name} ({PROGRAM.acronym}/{PROGRAM.campus}) a registrar as
          atividades do mês e gerar a folha de frequência. Esta página explica quais dados o app usa, onde eles
          ficam e como apagá-los.
        </p>

        <h2>Onde seus dados ficam</h2>
        <ul>
          <li>
            <strong>No seu navegador.</strong> Perfil (nome, GAT e perfil no programa) e atividades ficam guardados
            neste aparelho. O app funciona sem login e sem internet depois de aberto.
          </li>
          <li>
            <strong>No seu Google Drive, se você quiser.</strong> Ao entrar com o Google e ativar a cópia, cada mês
            é salvo como arquivo na pasta <strong>{folder}</strong> do seu próprio Drive, assim como a folha em
            Word quando você pede. Você pode abrir, baixar ou apagar esses arquivos quando quiser.
          </li>
          <li>
            <strong>Não há banco de dados do app.</strong> O servidor não guarda suas atividades, sua folha nem as
            cópias.
          </li>
        </ul>

        <h2>Dados da sua conta Google</h2>
        <p>Ao entrar com o Google, o app recebe somente:</p>
        <ul>
          <li>
            <strong>Nome, e-mail, foto e identificador da conta</strong>, para mostrar com qual conta você entrou e
            separar a cópia de cada conta neste navegador.
          </li>
          <li>
            <strong>Acesso apenas aos arquivos que o próprio app cria no seu Drive</strong> (permissão{" "}
            <code>drive.file</code>). O app não vê, não lê e não altera nenhum outro arquivo do seu Drive.
          </li>
        </ul>
        <p>
          Para manter a cópia funcionando, o servidor guarda a chave de renovação do Google{" "}
          <strong>criptografada num cookie do seu próprio navegador</strong>. Ela não é gravada em nenhum outro
          lugar e é revogada quando você usa “Sair do Google”.
        </p>
        <p>
          O uso das informações recebidas das APIs do Google segue a{" "}
          <a
            href="https://developers.google.com/terms/api-services-user-data-policy"
            target="_blank"
            rel="noopener noreferrer"
          >
            Política de Dados do Usuário dos Serviços de API do Google
          </a>
          , incluindo os requisitos de uso limitado. Os dados não são vendidos, compartilhados com terceiros nem
          usados para publicidade ou treinamento de modelos de IA.
        </p>

        <h2>Estatísticas de acesso</h2>
        <p>
          O site usa o Vercel Analytics para contar visitas de forma agregada, sem cookies de rastreamento e sem
          acesso ao conteúdo da sua folha.
        </p>

        <h2>Como apagar seus dados</h2>
        <ul>
          <li>
            Neste aparelho: na tela de entrada, use <strong>Excluir</strong> no cartão do perfil.
          </li>
          <li>
            No Drive: apague a pasta <strong>{folder}</strong>.
          </li>
          <li>
            Acesso do app à conta: use <strong>Sair do Google</strong> no app ou remova o acesso em{" "}
            <a href={PROGRAM.drive.revokeUrl} target="_blank" rel="noopener noreferrer">
              myaccount.google.com/permissions
            </a>
            .
          </li>
        </ul>

        <h2>Seus direitos (LGPD)</h2>
        <p>
          Você pode pedir informações sobre o tratamento dos seus dados, correção ou eliminação. Como os dados ficam
          no seu aparelho e no seu Drive, a maior parte dessas ações está nas suas mãos. Para dúvidas, abra uma
          issue no{" "}
          <a href={PROGRAM.links.repository} target="_blank" rel="noopener noreferrer">
            repositório do projeto
          </a>{" "}
          (sem incluir dados pessoais) ou fale com a coordenação do seu GAT.
        </p>
      </article>
    </main>
  );
}
