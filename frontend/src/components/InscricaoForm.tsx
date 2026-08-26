import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  buscarMunicipiosPorNome,
  enviarInscricao,
  ErroInscricao,
  UFS,
  type MunicipioBusca,
  type Perfil,
} from "../lib/inscricao";
import { ErroApi, estadoEnvioQueryOptions } from "../lib/api";
import { useProvaDeTrabalho } from "../lib/usePow";
import { NotificacoesAparelho } from "./NotificacoesAparelho";

const PERFIS: Array<{ valor: Perfil; rotulo: string; descricao: string }> = [
  {
    valor: "cidadao",
    rotulo: "Cidadão",
    descricao: "Quero acompanhar os alertas da minha região.",
  },
  {
    valor: "lideranca",
    rotulo: "Liderança comunitária",
    descricao: "Represento uma comunidade ou organização de base.",
  },
  {
    valor: "instituicao",
    rotulo: "Instituição",
    descricao: "Bombeiros, MPF, IBAMA, FUNAI, defesa civil e afins.",
  },
];

const AVISO_INSTITUCIONAL =
  "Emails de domínio institucional (.gov.br, .mp.br, .jus.br, .leg.br, .mil.br, .edu.br) são verificados automaticamente. Outros domínios ficam pendentes de verificação manual.";

const MAX_MUNICIPIOS = 10;

type Abrangencia = "municipios" | "uf";

interface Erros {
  email?: string;
  orgao?: string;
  area?: string;
  abrangencia?: string;
}

export function InscricaoForm() {
  const idBase = useId();
  const [perfil, setPerfil] = useState<Perfil>("cidadao");
  const [email, setEmail] = useState("");
  const [organizacao, setOrganizacao] = useState("");
  const [orgao, setOrgao] = useState("");
  const [area, setArea] = useState("");
  const [abrangencia, setAbrangencia] = useState<Abrangencia>("municipios");
  const [uf, setUf] = useState("");
  const [municipios, setMunicipios] = useState<MunicipioBusca[]>([]);
  const [honeypot, setHoneypot] = useState("");
  const [consentimento, setConsentimento] = useState(false);
  const [erros, setErros] = useState<Erros>({});
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [erroDeRede, setErroDeRede] = useState(false);
  const [sucesso, setSucesso] = useState(false);
  /* Estado real do envio de email, lido do servidor — nunca presumido. */
  const estadoEnvio = useQuery(estadoEnvioQueryOptions);
  const envioAtivo = estadoEnvio.data?.envio_email_ativo ?? null;

  const emailRef = useRef<HTMLInputElement>(null);
  const orgaoRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLInputElement>(null);
  const abrangenciaRef = useRef<HTMLInputElement>(null);
  const consentimentoRef = useRef<HTMLInputElement>(null);
  const sucessoRef = useRef<HTMLDivElement>(null);

  const prova = useProvaDeTrabalho();

  useEffect(() => {
    if (sucesso) sucessoRef.current?.focus();
  }, [sucesso]);

  const rotuloBotao =
    prova.estado === "obtendo" || prova.estado === "resolvendo"
      ? "Verificando…"
      : enviando
        ? "Enviando…"
        : "Quero receber os alertas";

  function validar(): Erros {
    const novos: Erros = {};
    const emailLimpo = email.trim();
    if (!emailLimpo) novos.email = "Informe seu email.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailLimpo))
      novos.email = "Email inválido. Confira o endereço digitado.";

    if (perfil === "instituicao") {
      if (!orgao.trim()) novos.orgao = "Informe o órgão.";
      if (!area.trim()) novos.area = "Informe a área de atuação.";
    }

    if (abrangencia === "municipios") {
      if (municipios.length === 0)
        novos.abrangencia = "Escolha ao menos um município.";
      else if (municipios.length > MAX_MUNICIPIOS)
        novos.abrangencia = `Escolha no máximo ${MAX_MUNICIPIOS} municípios.`;
    } else if (!uf) {
      novos.abrangencia = "Escolha um estado.";
    }
    return novos;
  }

  async function aoEnviar(evento: React.FormEvent) {
    evento.preventDefault();
    setErroEnvio(null);
    setErroDeRede(false);

    if (!consentimento) {
      consentimentoRef.current?.focus();
      return;
    }

    if (enviando) return;

    const novos = validar();
    setErros(novos);
    if (Object.keys(novos).length > 0) {
      /* O foco vai para o primeiro campo com problema. */
      if (novos.email) emailRef.current?.focus();
      else if (novos.orgao) orgaoRef.current?.focus();
      else if (novos.area) areaRef.current?.focus();
      else abrangenciaRef.current?.focus();
      return;
    }

    const dados = {
      perfil,
      email: email.trim(),
      uf: abrangencia === "uf" ? uf : null,
      municipios_ibge:
        abrangencia === "municipios" ? municipios.map((m) => m.codigo_ibge) : [],
      organizacao: perfil === "lideranca" && organizacao.trim() ? organizacao.trim() : null,
      orgao: perfil === "instituicao" ? orgao.trim() : null,
      area_atuacao: perfil === "instituicao" ? area.trim() : null,
      honeypot,
    };

    setEnviando(true);
    try {
      try {
        await enviarInscricao(dados, await prova.obterProva());
      } catch (erro) {
        /* Desafio é de uso único e vale 15 min: refaz a prova UMA vez. */
        if (erro instanceof ErroInscricao && erro.verificacaoInvalida) {
          await enviarInscricao(dados, await prova.obterProva(true));
        } else {
          throw erro;
        }
      }
      prova.descartar();
      setSucesso(true);
    } catch (erro) {
      if (erro instanceof ErroApi) {
        setErroDeRede(true);
        setErroEnvio(erro.message);
      } else if (erro instanceof ErroInscricao) {
        setErroEnvio(erro.message);
      } else {
        setErroEnvio(
          "Não foi possível enviar o cadastro. Tente de novo em instantes.",
        );
      }
    } finally {
      setEnviando(false);
    }
  }

  if (sucesso) {
    return (
      <section
        className="glass form-card form-sucesso"
        ref={sucessoRef}
        tabIndex={-1}
        aria-labelledby={`${idBase}-sucesso`}
      >
        <p className="form-sucesso-icone" aria-hidden="true">
          ✓
        </p>
        {/*
          O texto NUNCA afirma que um email foi enviado sem que o servidor
          diga que o envio está ativo. Enquanto vw_estado_envio.envio_email_ativo
          for false (situação de hoje), só a primeira tela pode aparecer.
        */}
        {envioAtivo === true ? (
          <>
            <h2 id={`${idBase}-sucesso`}>Falta um passo.</h2>
            <p>
              Acabamos de enviar um email para você. Abra e clique no link para
              confirmar seu cadastro. Se não confirmar em 72 horas, apagamos o
              cadastro.
            </p>
            <p className="form-aviso" role="note">
              Não achou o email? Procure na caixa de spam ou lixo eletrônico.
            </p>
          </>
        ) : envioAtivo === false ? (
          <>
            <h2 id={`${idBase}-sucesso`}>Cadastro recebido — e ainda não ativo.</h2>
            <p>
              Guardamos sua inscrição, mas ainda <strong>não</strong> enviamos
              email de confirmação: o provedor de envio está sendo contratado e
              nenhuma mensagem saiu deste sistema até hoje. Enquanto isso, seu
              cadastro fica parado, sem receber nada.
            </p>
            <p className="form-aviso" role="note">
              Assim que o envio for ligado, você receberá o pedido de
              confirmação neste endereço. Se em 90 dias isso não tiver
              acontecido, apagamos seu email automaticamente e você não precisa
              fazer nada.
            </p>
          </>
        ) : (
          <>
            <h2 id={`${idBase}-sucesso`}>Cadastro recebido.</h2>
            <p>
              Guardamos sua inscrição. Estamos consultando a base para dizer se
              o envio de email de confirmação já está ativo — nenhum email é
              dado como enviado sem essa confirmação.
            </p>
          </>
        )}
      </section>
    );
  }


  const bloqueado = !consentimento || enviando;

  return (
    <form className="form-inscricao" onSubmit={aoEnviar} noValidate>
      <fieldset className="glass form-card">
        <legend>Você é</legend>
        <div className="form-perfis">
          {PERFIS.map((opcao) => (
            <label className="form-perfil" key={opcao.valor}>
              <input
                type="radio"
                name="perfil"
                value={opcao.valor}
                checked={perfil === opcao.valor}
                onChange={() => setPerfil(opcao.valor)}
                onFocus={prova.iniciar}
              />
              <span>
                <strong>{opcao.rotulo}</strong>
                <small>{opcao.descricao}</small>
              </span>
            </label>
          ))}
        </div>

        {perfil === "instituicao" && (
          <p className="form-nota-institucional">{AVISO_INSTITUCIONAL}</p>
        )}
      </fieldset>

      <div className="glass form-card">
        <div className="form-campo">
          <label htmlFor={`${idBase}-email`}>
            {perfil === "instituicao" ? "Email institucional" : "Email"}
          </label>
          <input
            id={`${idBase}-email`}
            ref={emailRef}
            type="email"
            autoComplete="email"
            value={email}
            onFocus={prova.iniciar}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={erros.email ? true : undefined}
            aria-describedby={erros.email ? `${idBase}-email-erro` : undefined}
          />
          {erros.email && (
            <p className="form-erro" id={`${idBase}-email-erro`}>
              {erros.email}
            </p>
          )}
        </div>

        {perfil === "lideranca" && (
          <div className="form-campo">
            <label htmlFor={`${idBase}-org`}>Organização (opcional)</label>
            <input
              id={`${idBase}-org`}
              type="text"
              value={organizacao}
              onChange={(e) => setOrganizacao(e.target.value)}
            />
          </div>
        )}

        {perfil === "instituicao" && (
          <>
            <div className="form-campo">
              <label htmlFor={`${idBase}-orgao`}>Órgão</label>
              <input
                id={`${idBase}-orgao`}
                ref={orgaoRef}
                type="text"
                value={orgao}
                onChange={(e) => setOrgao(e.target.value)}
                aria-invalid={erros.orgao ? true : undefined}
                aria-describedby={
                  erros.orgao ? `${idBase}-orgao-erro` : undefined
                }
              />
              {erros.orgao && (
                <p className="form-erro" id={`${idBase}-orgao-erro`}>
                  {erros.orgao}
                </p>
              )}
            </div>
            <div className="form-campo">
              <label htmlFor={`${idBase}-area`}>Área de atuação</label>
              <input
                id={`${idBase}-area`}
                ref={areaRef}
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                aria-invalid={erros.area ? true : undefined}
                aria-describedby={erros.area ? `${idBase}-area-erro` : undefined}
              />
              {erros.area && (
                <p className="form-erro" id={`${idBase}-area-erro`}>
                  {erros.area}
                </p>
              )}
            </div>
          </>
        )}

        {/* Campo-isca: fora da tela, invisível a leitores de tela e ao teclado. */}
        <div className="form-isca" aria-hidden="true">
          <label htmlFor={`${idBase}-honeypot`}>Empresa</label>
          <input
            id={`${idBase}-honeypot`}
            name="honeypot"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
          />
        </div>
      </div>

      <fieldset className="glass form-card">
        <legend>Abrangência</legend>
        <div className="form-abrangencia-opcoes">
          <label className="form-perfil">
            <input
              ref={abrangenciaRef}
              type="radio"
              name="abrangencia"
              checked={abrangencia === "municipios"}
              onChange={() => setAbrangencia("municipios")}
              onFocus={prova.iniciar}
              aria-describedby={
                erros.abrangencia ? `${idBase}-abr-erro` : undefined
              }
            />
            <span>
              <strong>Municípios específicos</strong>
              <small>Até {MAX_MUNICIPIOS} municípios.</small>
            </span>
          </label>
          <label className="form-perfil">
            <input
              type="radio"
              name="abrangencia"
              checked={abrangencia === "uf"}
              onChange={() => setAbrangencia("uf")}
              onFocus={prova.iniciar}
            />
            <span>
              <strong>Estado inteiro</strong>
              <small>Uma unidade da federação.</small>
            </span>
          </label>
        </div>

        {abrangencia === "municipios" ? (
          <SeletorMunicipios
            idBase={`${idBase}-mun`}
            escolhidos={municipios}
            onMudar={setMunicipios}
            max={MAX_MUNICIPIOS}
          />
        ) : (
          <div className="form-campo">
            <label htmlFor={`${idBase}-uf`}>Estado</label>
            <select
              id={`${idBase}-uf`}
              value={uf}
              onChange={(e) => setUf(e.target.value)}
            >
              <option value="">Selecione um estado</option>
              {UFS.map((item) => (
                <option key={item.sigla} value={item.sigla}>
                  {item.nome} ({item.sigla})
                </option>
              ))}
            </select>
          </div>
        )}

        {erros.abrangencia && (
          <p className="form-erro" id={`${idBase}-abr-erro`}>
            {erros.abrangencia}
          </p>
        )}

        <p className="form-privacidade">
          Não pedimos seu endereço. A menor área que registramos é o município.
          Este projeto existe para proteger quem defende a floresta — uma base
          que localizasse essas pessoas seria parte do problema.
        </p>
      </fieldset>

      <NotificacoesAparelho
        resumoAbrangencia={
          abrangencia === "municipios"
            ? municipios.length > 0
              ? `os municípios escolhidos (${municipios.map((m) => m.nome).join(", ")})`
              : "os municípios que você escolher acima"
            : uf
              ? `o estado de ${uf}`
              : "o estado que você escolher acima"
        }
      />

      <section className="glass form-card form-lgpd">
        <h2>Como tratamos seus dados</h2>
        <p>
          <strong>O que coletamos</strong> — Seu email, o perfil que você
          escolher e os municípios (ou o estado) sobre os quais quer receber
          alertas. Para instituições, também o órgão e a área de atuação.
        </p>
        <p>
          <strong>Para que usamos</strong> — Só para avisar você quando um
          satélite detectar sinal de fogo (o que o INPE chama de{" "}
          <em>foco de calor</em>) dentro ou perto das terras indígenas que você
          escolheu. Nada além disso. Não vendemos, não cedemos e não entregamos
          seu email a ninguém que queira usá-lo para outra coisa — nem a órgão
          público, nem a empresa.
        </p>
        <p>
          Duas empresas encostam no seu email porque o serviço não funciona sem
          elas: a que guarda o banco de dados (Supabase, servidores no Brasil) e
          a que vai disparar os emails (Resend, servidores nos Estados Unidos).
          Elas só podem tratar seu dado para essa finalidade e sob nossa
          instrução. Se trocarmos de fornecedor, atualizamos esta página.
        </p>
        <p>
          <strong>O que NÃO pedimos</strong> — Não pedimos o endereço da sua
          casa, nem seu nome completo, nem seu documento, nem a sua localização
          exata. A menor área que registramos é o município.
        </p>
        <p>
          Isso é de propósito. Este projeto existe para proteger quem defende a
          floresta. Um banco de dados que dissesse onde essas pessoas moram
          seria parte do problema.
        </p>
        <p>
          <strong>O que o sistema registra sozinho</strong> — Para impedir que
          um robô encha o cadastro de endereços falsos, o sistema guarda um
          código embaralhado do número da sua conexão com a internet (o IP),
          junto com a data e a hora da tentativa. O número em si nunca é
          gravado, e o código embaralhado não é usado para saber quem é você nem
          onde você está. Esse registro é apagado depois de 2 dias.
        </p>
        <p>
          <strong>Por quanto tempo guardamos</strong> — Enquanto o envio de
          email não estiver ativo, guardamos seu cadastro por até 90 dias e
          depois apagamos automaticamente. Quando o envio for ligado, você
          receberá um pedido de confirmação: confirmando, guardamos enquanto
          você quiser receber os alertas; não confirmando em 72 horas, apagamos
          tudo.
        </p>
        <p>
          <strong>Como sair</strong> — É de graça e vale como retirada da sua
          autorização. Enquanto não houver email, escreva para o contato abaixo
          e apagamos seu registro na hora. Quando o envio começar, todo email
          trará um link para sair da lista, com o mesmo efeito imediato: seu
          email, sua organização e seus dados de contato são apagados na hora,
          não no fim do mês.
        </p>
        <p>
          Fica guardado um código embaralhado, feito a partir do seu email, que
          serve para uma coisa só: não voltarmos a mandar alerta para quem pediu
          para sair. Esse código não permite reconstruir seu endereço, mas a lei
          ainda o trata como dado seu, e você pode pedir que ele também seja
          apagado. Esse registro é apagado sozinho depois de 90 dias.
        </p>
        <p>
          <strong>Base legal</strong> — Consentimento, art. 7º, I da Lei
          13.709/2018 (LGPD).
        </p>
        <p>
          <strong>Quem responde por isto</strong> — Denis Moura de Oliveira
          Rocha, autor e responsável pelo projeto Guardião da Floresta.
        </p>
        <p>
          Para pedir seus dados, saber se existem, corrigir, apagar, saber como
          foram usados, levar seu email para outro serviço ou retirar sua
          autorização, escreva para:{" "}
          {/* Lacuna real: melhor mostrar a pendência do que fingir canal. */}
          <span className="form-pendencia">[EMAIL DE CONTATO A DEFINIR]</span>.
          Respondemos em até 15 dias.
        </p>
        <p>
          Se preferir, você também pode reclamar diretamente à Autoridade
          Nacional de Proteção de Dados (ANPD), pelo site gov.br/anpd.
        </p>

        <label className="form-consentimento" htmlFor={`${idBase}-consent`}>
          <input
            id={`${idBase}-consent`}
            ref={consentimentoRef}
            type="checkbox"
            checked={consentimento}
            onChange={(e) => setConsentimento(e.target.checked)}
            onFocus={prova.iniciar}
          />
          <span>
            Li e concordo com o uso do meu email para receber alertas do Guardião
            da Floresta, nas condições acima. Sei que posso sair a qualquer
            momento, de graça.
          </span>
        </label>

      </section>

      <p className="form-tarja" role="note">
        Cadastro em fase de ativação: o envio automático de alertas ainda está
        sendo configurado junto ao provedor de email.
      </p>

      <div className="form-envio">
        <button
          type="submit"
          className="btn-primary"
          aria-disabled={bloqueado || undefined}
          aria-describedby={`${idBase}-motivo`}
        >
          {rotuloBotao}
        </button>
        <p className="form-motivo" id={`${idBase}-motivo`}>
          {!consentimento
            ? "Marque o consentimento para continuar"
            : prova.estado === "resolvendo" || prova.estado === "obtendo"
              ? "Verificação anti-robô em andamento no seu navegador."
              : prova.estado === "pronto"
                ? "Verificação anti-robô concluída."
                : "\u00a0"}
        </p>
      </div>

      <p className="sr-only" aria-live="polite">
        {prova.estado === "obtendo" || prova.estado === "resolvendo"
          ? "Verificando, aguarde."
          : prova.estado === "pronto"
            ? "Verificação concluída."
            : ""}
      </p>

      {(prova.estado === "obtendo" ||
        prova.estado === "resolvendo" ||
        enviando) && (
        <div
          className="form-progresso"
          role="progressbar"
          aria-label="Verificando"
        >
          <span />
        </div>
      )}

      {erroEnvio && (
        <div className="form-erro-envio" role="alert">
          <p>{erroEnvio}</p>
          {erroDeRede && (
            <button
              type="button"
              className="doc-back"
              onClick={() => {
                setErroEnvio(null);
                setErroDeRede(false);
              }}
            >
              Tentar de novo
            </button>
          )}
        </div>
      )}
    </form>
  );
}

/* Autocompletar de municípios: 3 caracteres, debounce de 300 ms, fichas removíveis. */
function SeletorMunicipios({
  idBase,
  escolhidos,
  onMudar,
  max,
}: {
  idBase: string;
  escolhidos: MunicipioBusca[];
  onMudar: (lista: MunicipioBusca[]) => void;
  max: number;
}) {
  const [termo, setTermo] = useState("");
  const [resultados, setResultados] = useState<MunicipioBusca[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listaRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const limpo = termo.trim();
    if (limpo.length < 3) {
      setResultados([]);
      setErro(null);
      return;
    }
    let cancelado = false;
    setBuscando(true);
    const timer = setTimeout(() => {
      buscarMunicipiosPorNome(limpo)
        .then((lista) => {
          if (!cancelado) {
            setResultados(lista);
            setErro(null);
          }
        })
        .catch((e: unknown) => {
          if (!cancelado)
            setErro(
              e instanceof Error ? e.message : "Falha ao buscar municípios.",
            );
        })
        .finally(() => {
          if (!cancelado) setBuscando(false);
        });
    }, 300);
    return () => {
      cancelado = true;
      clearTimeout(timer);
    };
  }, [termo]);

  const adicionar = useCallback(
    (m: MunicipioBusca) => {
      if (escolhidos.some((e) => e.codigo_ibge === m.codigo_ibge)) return;
      if (escolhidos.length >= max) return;
      onMudar([...escolhidos, m]);
      setTermo("");
      setResultados([]);
      inputRef.current?.focus();
    },
    [escolhidos, max, onMudar],
  );

  const aoTeclar = (e: KeyboardEvent) => {
    const opcoes = Array.from(
      listaRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [],
    );
    if (opcoes.length === 0) return;
    const i = opcoes.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      // Do input (i === -1) a seta desce para a primeira opção.
      opcoes[i < 0 ? 0 : (i + 1) % opcoes.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      // Do input a seta sobe para a última opção, não para a penúltima.
      opcoes[i < 0 ? opcoes.length - 1 : (i - 1 + opcoes.length) % opcoes.length]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setResultados([]);
      inputRef.current?.focus();
    }
  };

  const statusBusca = buscando
    ? "Buscando municípios…"
    : resultados.length > 0
      ? `${resultados.length} município(s) encontrado(s).`
      : "";
  const limiteAtingido = escolhidos.length >= max;

  return (
    <div className="form-campo" onKeyDown={aoTeclar}>
      <label htmlFor={idBase}>Buscar município</label>
      <input
        id={idBase}
        ref={inputRef}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={resultados.length > 0}
        aria-controls={`${idBase}-lista`}
        value={termo}
        onChange={(e) => {
          if (!limiteAtingido) setTermo(e.target.value);
        }}
        aria-describedby={`${idBase}-dica`}
        readOnly={limiteAtingido}
        aria-disabled={limiteAtingido || undefined}
      />
      <p className="form-dica" id={`${idBase}-dica`}>
        {escolhidos.length >= max
          ? `Limite de ${max} municípios atingido. Remova um para trocar.`
          : "Digite ao menos 3 letras do nome do município."}
      </p>

      <p className="sr-only" role="status">
        {statusBusca}
      </p>
      {buscando && <p className="form-dica">Buscando…</p>}
      {erro && <p className="form-erro">{erro}</p>}

      {resultados.length > 0 && (
        <ul
          id={`${idBase}-lista`}
          ref={listaRef}
          className="form-resultados"
          role="listbox"
          aria-label="Municípios encontrados"
        >
          {resultados.map((m) => (
            <li key={m.codigo_ibge} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected="false"
                onClick={() => adicionar(m)}
              >
                {m.nome} <span>({m.uf})</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {escolhidos.length > 0 && (
        <ul className="form-fichas" aria-label="Municípios escolhidos">
          {escolhidos.map((m) => (
            <li key={m.codigo_ibge}>
              <span>
                {m.nome} ({m.uf})
              </span>
              <button
                type="button"
                aria-label={`Remover ${m.nome} (${m.uf})`}
                onClick={() =>
                  onMudar(
                    escolhidos.filter((e) => e.codigo_ibge !== m.codigo_ibge),
                  )
                }
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
