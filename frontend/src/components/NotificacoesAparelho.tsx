import { useEffect, useId, useState } from "react";

/*
 * "Receber alertas neste aparelho" — notificação do navegador.
 *
 * O que existe hoje: a detecção de suporte e o estado real da permissão.
 * O que NÃO existe: chave VAPID, tabela de assinaturas e disparador no
 * servidor. Sem os três, `pushManager.subscribe()` falharia em silêncio — por
 * isso não registramos service worker nem assinamos nada aqui. O botão fica
 * com aria-disabled (nunca `disabled`, para seguir focalizável) e o texto diz
 * com todas as letras que nenhuma notificação sairá até o disparo ser ligado.
 *
 * A permissão NUNCA é pedida no carregamento — só depois de clique explícito.
 * Pedido automático é a causa nº 1 de bloqueio permanente.
 */
type Suporte = "verificando" | "ok" | "sem-suporte";

interface Props {
  /* Resumo da abrangência já escolhida no formulário — nunca um segundo
   * seletor de região. */
  resumoAbrangencia: string;
}

export function NotificacoesAparelho({ resumoAbrangencia }: Props) {
  const idBase = useId();
  const idTitulo = `${idBase}-push-titulo`;
  const idAviso = `${idBase}-push-aviso`;

  const [suporte, setSuporte] = useState<Suporte>("verificando");
  const [permissao, setPermissao] = useState<NotificationPermission | null>(
    null,
  );
  const [pediu, setPediu] = useState(false);

  useEffect(() => {
    const tem =
      "Notification" in window &&
      "serviceWorker" in navigator &&
      "PushManager" in window;
    setSuporte(tem ? "ok" : "sem-suporte");
    if (tem) setPermissao(Notification.permission);
  }, []);

  const pedirPermissao = async () => {
    if (suporte !== "ok") return;
    setPediu(true);
    try {
      const resposta = await Notification.requestPermission();
      setPermissao(resposta);
    } catch {
      setPermissao(Notification.permission);
    }
  };

  return (
    <section className="glass form-card" aria-labelledby={idTitulo}>
      <h2 id={idTitulo}>Receber alertas neste aparelho</h2>
      <p>
        A notificação do navegador aparece no aparelho mesmo com este painel
        fechado. Ela seguiria {resumoAbrangencia} — a mesma abrangência que você
        escolheu acima. Não pedimos sua localização.
      </p>

      {suporte === "sem-suporte" && (
        <p className="form-tarja" role="status">
          Este navegador não oferece notificação de site. No iPhone e no iPad
          isso só funciona se você adicionar este site à tela de início (botão
          de compartilhar → “Adicionar à Tela de Início”) e abrir por lá.
        </p>
      )}

      {suporte === "ok" && (
        <>
          <p className="form-privacidade" role="status">
            Permissão neste navegador:{" "}
            <strong>
              {permissao === "granted"
                ? "concedida"
                : permissao === "denied"
                  ? "bloqueada"
                  : "ainda não pedida"}
            </strong>
            .
            {permissao === "denied" &&
              " Como você bloqueou, o site não consegue mais perguntar: é preciso reativar nas configurações do navegador para este endereço."}
          </p>

          {permissao === "default" && (
            <button
              type="button"
              className="btn-secundario"
              onClick={() => void pedirPermissao()}
            >
              {pediu ? "Aguardando sua resposta…" : "Permitir notificações"}
            </button>
          )}
        </>
      )}

      <p className="form-tarja" id={idAviso}>
        O disparo das notificações ainda não foi ligado. Mesmo permitindo agora,
        nenhuma notificação será enviada até que isso exista — igual ao envio
        por email, que também está desligado.
      </p>

      <button
        type="button"
        className="btn-primary"
        aria-disabled="true"
        aria-describedby={idAviso}
        onClick={(evento) => {
          evento.preventDefault();
          evento.stopPropagation();
        }}
      >
        Ativar alertas neste aparelho (indisponível)
      </button>
    </section>
  );
}
