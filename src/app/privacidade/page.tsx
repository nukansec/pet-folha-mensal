import type { Metadata } from "next";
import Link from "next/link";
import { PROGRAM } from "@/config/program";

const appName = `${PROGRAM.acronym} ${PROGRAM.campus}: Folha de Frequência Mensal`;

export const metadata: Metadata = {
  title: `Privacidade · ${PROGRAM.acronym} ${PROGRAM.campus}`,
  description: `Como a Folha de Frequência Mensal do ${PROGRAM.acronym} usa seus dados, a conta Google e o Google Drive.`,
};

function longDate(iso: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
}

/**
 * Política de privacidade do app (exigida pelo Google para publicar a tela de
 * consentimento OAuth). Cada afirmação corresponde ao que o código faz; onde
 * cada uma é garantida está em docs/adr/0004-copia-no-drive.md e no PR que
 * criou esta versão. Dados do programa e o contato vêm de PROGRAM (ADR 0001).
 */
export default function PrivacyPage() {
  const folder = PROGRAM.drive.folderName;
  const contact = PROGRAM.links.privacyContact;
  return (
    <main className="privacy-page" id="conteudo">
      <article>
        <p>
          <Link href="/">← Voltar à folha</Link>
        </p>
        <h1>Privacidade</h1>
        <p className="access-hint">Atualizada em {longDate(PROGRAM.privacy.updatedAt)}.</p>

        <p>
          A {appName} ajuda participantes do {PROGRAM.name} ({PROGRAM.acronym}/{PROGRAM.campus}) a registrar as
          atividades do mês e gerar a folha de frequência. É uma ferramenta auxiliar e não oficial: a entrega da
          folha segue o procedimento do programa e da coordenação do seu GAT. Esta página explica quais dados o
          app usa, onde eles ficam e como apagá-los.
        </p>

        <h2>Quem é responsável</h2>
        <p>
          O app é mantido por {PROGRAM.author.name}, {PROGRAM.privacy.maintainerRole}. Contato:{" "}
          <a href={`mailto:${contact}`}>{contact}</a>.
        </p>

        <h2>Quais dados o app usa e para quê</h2>
        <ul>
          <li>
            <strong>Dados da folha</strong>: nome, perfil e GAT que você informa, e as atividades do mês (data,
            horário, local, modalidade e descrição). Servem só para montar a sua folha de frequência.
          </li>
          <li>
            <strong>Dados da conta Google</strong>, apenas se você escolher entrar com o Google: nome, e-mail, foto e
            identificador da conta. Servem para mostrar com qual conta você entrou e separar a cópia de cada conta
            neste navegador.
          </li>
          <li>
            <strong>Acesso ao Google Drive limitado aos arquivos que o próprio app cria</strong> (permissão{" "}
            <code>drive.file</code>). O app não vê, não lê e não altera nenhum outro arquivo do seu Drive.
          </li>
        </ul>

        <h2>Onde os dados ficam</h2>
        <ul>
          <li>
            <strong>No seu navegador.</strong> Perfil e atividades ficam guardados neste aparelho. O app funciona sem
            login. Com o Google, o navegador também guarda uma lista técnica para continuar a cópia (identificador da
            conta, identificadores dos arquivos no Drive e horários), sem o conteúdo da folha.
          </li>
          <li>
            <strong>No seu Google Drive, se você quiser.</strong> Ao entrar com o Google, cada mês é salvo como um
            arquivo <code>.json</code> na pasta <strong>{folder}</strong> do seu próprio Drive, e a folha em Word
            (<code>.docx</code>) também, quando você pede. Só a sua conta tem acesso, a menos que você mesmo
            compartilhe.
          </li>
          <li>
            <strong>Num cookie criptografado do seu navegador.</strong> Para manter a cópia funcionando, o servidor
            guarda a chave de renovação do Google, junto com nome, e-mail e foto da conta, num cookie cifrado
            (AES-256-GCM) que só o servidor do app consegue abrir. Ela não é gravada em nenhum outro lugar.
          </li>
          <li>
            <strong>Não há banco de dados do app.</strong> O servidor não guarda suas atividades, sua folha nem as
            cópias; as rotas de login só trocam e renovam a autorização com o Google. A hospedagem (Vercel) pode
            manter registros técnicos de acesso, como qualquer site (por exemplo, endereço IP e página pedida),
            pelos prazos dela.
          </li>
        </ul>

        <h2>Compartilhamento</h2>
        <p>
          Os dados não são vendidos nem compartilhados com terceiros. O Google participa apenas como provedor do
          login e do Drive, e a Vercel como hospedagem do site. O uso das informações recebidas das APIs do Google
          segue a{" "}
          <a
            href="https://developers.google.com/terms/api-services-user-data-policy"
            target="_blank"
            rel="noopener noreferrer"
          >
            Política de Dados do Usuário dos Serviços de API do Google
          </a>
          , incluindo os requisitos de uso limitado: nada é usado para publicidade nem para treinar modelos de IA.
        </p>

        <h2>Estatísticas de acesso</h2>
        <p>
          O site usa o Vercel Analytics para contar visitas de forma agregada, sem cookies de rastreamento e sem
          acesso ao conteúdo da sua folha. Segundo a Vercel, cada visita registra a página visitada, a página de
          origem, o país, o navegador, o sistema e o tipo de aparelho; o endereço IP não é guardado. O app não
          envia eventos próprios: nada do que você registra na folha vai para essas estatísticas.
        </p>

        <h2>Por quanto tempo e como apagar</h2>
        <ul>
          <li>
            <strong>Neste aparelho</strong>, os dados ficam até você apagá-los: na tela de entrada, use{" "}
            <strong>Excluir</strong> no cartão do perfil (apaga o perfil e as atividades de todos os meses). Limpar
            os dados do site no navegador apaga tudo, inclusive a lista técnica da cópia.
          </li>
          <li>
            <strong>No Drive</strong>, os arquivos ficam até você apagar a pasta <strong>{folder}</strong>.
          </li>
          <li>
            <strong>O cookie de login</strong> vence em até 180 dias sem uso e, de qualquer forma, em um ano. Ao usar{" "}
            <strong>Sair do Google</strong>, o app pede ao Google o fim do acesso e apaga o cookie.
          </li>
          <li>
            <strong>O acesso do app à sua conta</strong> também pode ser removido a qualquer momento em{" "}
            <a href={PROGRAM.drive.revokeUrl} target="_blank" rel="noopener noreferrer">
              myaccount.google.com/permissions
            </a>
            .
          </li>
        </ul>

        <h2>Seus direitos (LGPD)</h2>
        <p>
          Pela Lei Geral de Proteção de Dados (Lei nº 13.709/2018), você pode pedir confirmação e acesso aos dados,
          correção, eliminação e informações sobre o tratamento. Como os dados ficam no seu aparelho e no seu Drive,
          a maior parte dessas ações está nas suas mãos, pelos passos acima. Para dúvidas ou pedidos, escreva para{" "}
          <a href={`mailto:${contact}`}>{contact}</a> (sem enviar dados de pacientes) ou fale com a coordenação do
          seu GAT.
        </p>
      </article>
    </main>
  );
}
