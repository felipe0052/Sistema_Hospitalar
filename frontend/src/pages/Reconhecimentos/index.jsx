import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { listarDiretorio } from "../../api/diretorio";
import {
  ROTULO_STATUS_INDICACAO,
  ROTULO_TIPO_RECONHECIMENTO,
  TIPOS_RECONHECIMENTO,
  atualizarReconhecimento,
  criarIndicacao,
  criarReconhecimento,
  excluirReconhecimento,
  listarColaboradoresFiltro,
  listarIndicacoes,
  listarMinhasIndicacoes,
  listarReconhecimentos,
  obterReconhecimento,
  recusarIndicacao,
} from "../../api/reconhecimentos";
import { listarSetores } from "../../api/setores";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Modal,
  Pagination,
  Select,
  Skeleton,
  Input,
  Textarea,
  useToast,
} from "../../components/ui";
import { useAuth } from "../../contexts/AuthContext";
import { useAutoAtualizacao } from "../../hooks/useAutoAtualizacao";
import { formatarData } from "../../utils/date";

const TAMANHO = 9;
const VARIANTE_TIPO = {
  PROMOCAO: "primary",
  DESTAQUE: "ativo",
  TEMPO_DE_CASA: "info",
  AGRADECIMENTO: "default",
};
const VARIANTE_STATUS = { PENDENTE: "warning", APROVADA: "ativo", RECUSADA: "inativo" };
const CHIPS_TIPO_RECONHECIMENTO = [
  { value: "", label: "Todos os tipos" },
  ...TIPOS_RECONHECIMENTO,
];
const CHIPS_ALVO = [
  { value: "", label: "Tudo" },
  { value: "COLABORADOR", label: "👤 Colaborador" },
  { value: "SETOR", label: "🏢 Setor" },
];

function iniciais(nome = "") {
  return nome
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

/** Campo de busca de colega (usa o diretório) com lista de resultados selecionável. */
function SeletorColega({ selecionado, onSelecionar, erro, excluirIdUsuario = null }) {
  const [termo, setTermo] = useState("");
  const [resultados, setResultados] = useState([]);
  const [buscando, setBuscando] = useState(false);

  useEffect(() => {
    if (termo.trim().length < 2) {
      setResultados([]);
      return undefined;
    }
    let cancelado = false;
    setBuscando(true);
    listarDiretorio({ busca: termo.trim(), tamanho: 8 })
      .then((dados) => {
        if (cancelado) return;
        const itens = dados?.itens || [];
        setResultados(
          excluirIdUsuario ? itens.filter((u) => u.id_usuario !== excluirIdUsuario) : itens,
        );
      })
      .catch(() => !cancelado && setResultados([]))
      .finally(() => !cancelado && setBuscando(false));
    return () => {
      cancelado = true;
    };
  }, [termo, excluirIdUsuario]);

  if (selecionado) {
    return (
      <div className="ui-field">
        <span className="ui-field__label">Colaborador</span>
        <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              aria-hidden="true"
              className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold bg-[#fff5f5] text-[#800020] border border-[#f1c5cf] shrink-0"
            >
              {iniciais(selecionado.nome)}
            </div>
            <span className="truncate text-[#1e293b]">
              <strong>{selecionado.nome}</strong>
              {selecionado.cargo ? (
                <span className="text-xs text-[#64748b]"> · {selecionado.cargo}</span>
              ) : (
                ""
              )}
            </span>
          </div>
          {onSelecionar && (
            <button
              type="button"
              onClick={() => onSelecionar(null)}
              className="text-xs font-semibold text-[#800020] underline cursor-pointer shrink-0"
            >
              Trocar
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <Input
        label="Buscar colaborador pelo nome"
        required
        id="busca-colega"
        type="search"
        placeholder="Digite ao menos 2 letras do nome"
        value={termo}
        onChange={(e) => setTermo(e.target.value)}
        error={erro}
      />
      {buscando && <p className="text-xs text-[#64748b] mt-1">Buscando…</p>}
      {!buscando && termo.trim().length >= 2 && resultados.length === 0 && (
        <p className="text-xs text-[#64748b] mt-1">Nenhum funcionário encontrado</p>
      )}
      {resultados.length > 0 && (
        <ul className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100 bg-white">
          {resultados.map((u) => (
            <li key={u.id_usuario}>
              <button
                type="button"
                onClick={() => onSelecionar(u)}
                className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 cursor-pointer flex items-center gap-2.5"
              >
                <span
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold bg-[#fff5f5] text-[#800020] border border-[#f1c5cf] shrink-0"
                >
                  {iniciais(u.nome)}
                </span>
                <span className="min-w-0 truncate">
                  <strong className="text-[#1e293b]">{u.nome}</strong>
                  <span className="text-xs text-[#64748b]">
                    {" "}
                    · {u.cargo || "Cargo não informado"} · {u.setor?.nome || "Setor não informado"}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Reconhecimentos() {
  const { usuario: usuarioLogado, temPerfil, ehLider, setoresLiderados } = useAuth();
  const podeGerir = temPerfil("ADMIN", "RH");
  const ehLiderSemVisaoTotal = ehLider && !podeGerir;
  const podeFiltrarEscopo = podeGerir || ehLider;
  const { sucesso, erro: toastErro } = useToast();
  const [params, setParams] = useSearchParams();
  const idDestaque = Number(params.get("reconhecimento")) || null;

  const [aba, setAba] = useState("mural");

  // Mural
  const [tipo, setTipo] = useState("");
  const [alvoTipo, setAlvoTipo] = useState("");
  const [setor, setSetor] = useState("");
  const [idColaborador, setIdColaborador] = useState("");
  const [setores, setSetores] = useState([]);
  const [colaboradoresFiltro, setColaboradoresFiltro] = useState([]);
  const [pagina, setPagina] = useState(1);
  const [lista, setLista] = useState({ itens: [], total: 0 });
  const [carregando, setCarregando] = useState(true);
  const [erroLista, setErroLista] = useState("");
  const [destacado, setDestacado] = useState(null);
  const refDestaque = useRef(null);

  // Indicações
  const [minhas, setMinhas] = useState([]);
  const [recebidas, setRecebidas] = useState({ itens: [], total: 0 });
  const [carregandoInd, setCarregandoInd] = useState(false);
  const [erroInd, setErroInd] = useState("");

  // Modal de indicação (colega ou setor)
  const [indicarAberto, setIndicarAberto] = useState(false);
  const [alvoTipoIndicar, setAlvoTipoIndicar] = useState("COLABORADOR");
  const [colegaIndicado, setColegaIndicado] = useState(null);
  const [setorIndicado, setSetorIndicado] = useState("");
  const [motivo, setMotivo] = useState("");
  const [errosIndicar, setErrosIndicar] = useState({});
  const [enviandoIndicacao, setEnviandoIndicacao] = useState(false);

  // Modal de reconhecimento (RH/Admin)
  const [formAberto, setFormAberto] = useState(false);
  const [editando, setEditando] = useState(null);
  const [formAlvoTipo, setFormAlvoTipo] = useState("COLABORADOR");
  const [colaborador, setColaborador] = useState(null);
  const [formSetor, setFormSetor] = useState("");
  const [formTipo, setFormTipo] = useState("DESTAQUE");
  const [formTitulo, setFormTitulo] = useState("");
  const [formMensagem, setFormMensagem] = useState("");
  const [idIndicacao, setIdIndicacao] = useState(null);
  const [errosForm, setErrosForm] = useState({});
  const [salvando, setSalvando] = useState(false);

  const [excluindo, setExcluindo] = useState(null);
  const [recusando, setRecusando] = useState(null);
  const [processando, setProcessando] = useState(false);

  const carregarMural = useCallback(async ({ silencioso = false } = {}) => {
    if (!silencioso) setCarregando(true);
    setErroLista("");
    try {
      const dados = await listarReconhecimentos({
        tipo: tipo || undefined,
        id_setor: setor || undefined,
        alvo_tipo: alvoTipo || undefined,
        id_colaborador: idColaborador || undefined,
        pagina,
        tamanho: TAMANHO,
      });
      setLista(dados);
    } catch (err) {
      if (!silencioso) setErroLista(err?.mensagem || "Não foi possível carregar os reconhecimentos.");
    } finally {
      if (!silencioso) setCarregando(false);
    }
  }, [tipo, setor, alvoTipo, idColaborador, pagina]);

  const carregarIndicacoes = useCallback(async () => {
    setCarregandoInd(true);
    setErroInd("");
    try {
      setMinhas(await listarMinhasIndicacoes());
      if (podeGerir) {
        setRecebidas(await listarIndicacoes({ status: "PENDENTE", tamanho: 50 }));
      } else if (ehLiderSemVisaoTotal) {
        setRecebidas(await listarIndicacoes({ tamanho: 50 }));
      }
    } catch (err) {
      setErroInd(err?.mensagem || "Não foi possível carregar as indicações.");
    } finally {
      setCarregandoInd(false);
    }
  }, [podeGerir, ehLiderSemVisaoTotal]);

  useEffect(() => {
    carregarMural();
  }, [carregarMural]);

  useAutoAtualizacao(() => carregarMural({ silencioso: true }), { intervaloMs: 30000 });

  useEffect(() => {
    listarSetores()
      .then((dados) => setSetores(Array.isArray(dados) ? dados : dados?.itens || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!podeFiltrarEscopo) {
      setColaboradoresFiltro([]);
      return;
    }
    listarColaboradoresFiltro({ id_setor: setor || undefined })
      .then((dados) => setColaboradoresFiltro(Array.isArray(dados) ? dados : []))
      .catch(() => setColaboradoresFiltro([]));
  }, [podeFiltrarEscopo, setor]);

  useEffect(() => {
    if (aba !== "mural") carregarIndicacoes();
  }, [aba, carregarIndicacoes]);

  // Destino da notificação: ?reconhecimento=ID realça o card (busca o item se não estiver na página)
  useEffect(() => {
    if (!idDestaque) return;
    obterReconhecimento(idDestaque)
      .then(setDestacado)
      .catch(() => toastErro("Este conteúdo não está mais disponível."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idDestaque]);

  useEffect(() => {
    if (destacado && refDestaque.current) refDestaque.current.scrollIntoView({ block: "center" });
  }, [destacado]);

  function abrirIndicar() {
    setAlvoTipoIndicar("COLABORADOR");
    setColegaIndicado(null);
    setSetorIndicado("");
    setMotivo("");
    setErrosIndicar({});
    setIndicarAberto(true);
  }

  async function enviarIndicacao() {
    const erros = {};
    if (alvoTipoIndicar === "COLABORADOR" && !colegaIndicado) {
      erros.id_indicado = "Selecione o colega que deseja indicar.";
    } else if (
      alvoTipoIndicar === "COLABORADOR" &&
      colegaIndicado?.id_usuario === usuarioLogado?.id_usuario
    ) {
      erros.id_indicado = "Você não pode indicar a si mesmo.";
    }
    if (alvoTipoIndicar === "SETOR" && !setorIndicado) {
      erros.id_setor = "Selecione o setor que deseja indicar.";
    }
    if (motivo.trim().length < 3) {
      erros.motivo = "Conte o motivo da indicação.";
    }
    setErrosIndicar(erros);
    if (Object.keys(erros).length) return;

    setEnviandoIndicacao(true);
    try {
      await criarIndicacao({
        alvo_tipo: alvoTipoIndicar,
        id_indicado: alvoTipoIndicar === "COLABORADOR" ? colegaIndicado.id_usuario : undefined,
        id_setor: alvoTipoIndicar === "SETOR" ? Number(setorIndicado) : undefined,
        motivo: motivo.trim(),
      });
      sucesso("Indicação enviada ao RH.");
      setIndicarAberto(false);
      if (aba === "minhas") carregarIndicacoes();
    } catch (err) {
      if (err?.erros && Object.keys(err.erros).length) setErrosIndicar(err.erros);
      toastErro(err?.mensagem || "Não foi possível enviar a indicação.");
    } finally {
      setEnviandoIndicacao(false);
    }
  }

  function abrirNovoReconhecimento(indicacao = null) {
    setEditando(null);
    if (indicacao) {
      const isSetor = indicacao.alvo_tipo === "SETOR" || (!indicacao.indicado && indicacao.setor);
      if (isSetor) {
        setFormAlvoTipo("SETOR");
        setFormSetor(indicacao.setor ? String(indicacao.setor.id_setor) : "");
        setColaborador(null);
        setFormTitulo(`Reconhecimento ao Setor ${indicacao.setor?.nome || ""}`);
      } else {
        setFormAlvoTipo("COLABORADOR");
        setColaborador(indicacao.indicado);
        setFormSetor("");
        setFormTitulo("");
      }
      setFormMensagem(indicacao.motivo);
      setIdIndicacao(indicacao.id_indicacao);
    } else {
      setFormAlvoTipo("COLABORADOR");
      setColaborador(null);
      setFormSetor("");
      setFormTitulo("");
      setFormMensagem("");
      setIdIndicacao(null);
    }
    setFormTipo("DESTAQUE");
    setErrosForm({});
    setFormAberto(true);
  }

  function abrirEdicao(r) {
    setEditando(r);
    const isSetor = r.alvo_tipo === "SETOR" || (!r.colaborador && r.setor);
    setFormAlvoTipo(isSetor ? "SETOR" : "COLABORADOR");
    setColaborador(r.colaborador);
    setFormSetor(r.setor ? String(r.setor.id_setor) : "");
    setFormTipo(r.tipo);
    setFormTitulo(r.titulo);
    setFormMensagem(r.mensagem);
    setIdIndicacao(null);
    setErrosForm({});
    setFormAberto(true);
  }

  async function salvarReconhecimento() {
    const erros = {};
    if (formAlvoTipo === "COLABORADOR" && !colaborador) {
      erros.id_colaborador = "Selecione o colaborador.";
    }
    if (formAlvoTipo === "SETOR" && !formSetor) {
      erros.id_setor = "Selecione o setor a ser reconhecido.";
    }
    if (formTitulo.trim().length < 3) {
      erros.titulo = "Informe o título (mín. 3 caracteres).";
    }
    if (formMensagem.trim().length < 3) {
      erros.mensagem = "Escreva a mensagem do reconhecimento.";
    }
    setErrosForm(erros);
    if (Object.keys(erros).length) return;

    setSalvando(true);
    try {
      if (editando) {
        await atualizarReconhecimento(editando.id_reconhecimento, {
          tipo: formTipo,
          titulo: formTitulo.trim(),
          mensagem: formMensagem.trim(),
        });
        sucesso("Reconhecimento atualizado.");
      } else {
        await criarReconhecimento({
          alvo_tipo: formAlvoTipo,
          id_colaborador: formAlvoTipo === "COLABORADOR" ? colaborador.id_usuario : undefined,
          id_setor: formAlvoTipo === "SETOR" ? Number(formSetor) : undefined,
          tipo: formTipo,
          titulo: formTitulo.trim(),
          mensagem: formMensagem.trim(),
          id_indicacao: idIndicacao || undefined,
        });
        sucesso(formAlvoTipo === "SETOR" ? "Reconhecimento do setor publicado." : "Reconhecimento publicado.");
      }
      setFormAberto(false);
      await carregarMural();
      if (aba === "recebidas") await carregarIndicacoes();
    } catch (err) {
      if (err?.erros && Object.keys(err.erros).length) setErrosForm(err.erros);
      toastErro(err?.mensagem || "Não foi possível salvar o reconhecimento.");
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarExclusao() {
    setProcessando(true);
    try {
      await excluirReconhecimento(excluindo.id_reconhecimento);
      sucesso("Reconhecimento excluído.");
      setExcluindo(null);
      await carregarMural();
    } catch (err) {
      toastErro(err?.mensagem || "Não foi possível excluir.");
    } finally {
      setProcessando(false);
    }
  }

  async function confirmarRecusa() {
    setProcessando(true);
    try {
      await recusarIndicacao(recusando.id_indicacao);
      sucesso("Indicação recusada.");
      setRecusando(null);
      await carregarIndicacoes();
    } catch (err) {
      toastErro(err?.mensagem || "Não foi possível recusar a indicação.");
    } finally {
      setProcessando(false);
    }
  }

  function limparDestaque() {
    setDestacado(null);
    const novos = new URLSearchParams(params);
    novos.delete("reconhecimento");
    setParams(novos, { replace: true });
  }

  function limparFiltrosMural() {
    setTipo("");
    setAlvoTipo("");
    setSetor("");
    setIdColaborador("");
    setPagina(1);
  }

  function CartaoReconhecimento({ r, realce = false }) {
    const isSetor = r.alvo_tipo === "SETOR" || (!r.colaborador && r.setor);
    const c = r.colaborador || {};
    const s = r.setor || {};

    return (
      <Card
        ref={realce ? refDestaque : undefined}
        className={`flex flex-col justify-between h-full transition-shadow hover:shadow-md ${
          realce ? "ring-2 ring-[#800020] bg-gradient-to-b from-[#fff5f6] to-white" : ""
        }`}
        aria-label={`Reconhecimento: ${r.titulo}`}
      >
        <div className="space-y-3">
          {/* Topo: Avatar/Ícone + Dados do alvo + Badge de Tipo */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {isSetor ? (
                <div
                  aria-hidden="true"
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-lg font-bold bg-[#eff6ff] text-[#1d4ed8] border border-[#bfdbfe] shrink-0 shadow-xs"
                  title="Reconhecimento ao Setor"
                >
                  🏢
                </div>
              ) : (
                <div
                  aria-hidden="true"
                  className="w-11 h-11 rounded-full flex items-center justify-center text-xs font-bold bg-[#fff5f5] text-[#800020] border border-[#f1c5cf] shrink-0"
                >
                  {iniciais(c.nome)}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <p className="text-sm font-bold text-[#1e293b] truncate">
                    {isSetor ? s.nome || "Setor Hospitalar" : c.nome}
                  </p>
                  {isSetor && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      Setor
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#64748b] mt-0.5 truncate">
                  {isSetor
                    ? "Reconhecimento à equipe inteira"
                    : `${c.cargo || "Cargo não informado"} · ${c.setor?.nome || "Setor não informado"}`}
                </p>
              </div>
            </div>
            <div className="shrink-0">
              <Badge variant={VARIANTE_TIPO[r.tipo] || "default"}>
                {ROTULO_TIPO_RECONHECIMENTO[r.tipo] || r.tipo}
              </Badge>
            </div>
          </div>

          {/* Corpo: Título + Mensagem de elogio */}
          <div className="pt-3 border-t border-slate-100 space-y-1.5">
            <h2 className="text-base font-bold text-[#1e293b] leading-snug">🏆 {r.titulo}</h2>
            <p className="text-sm text-[#475569] leading-relaxed whitespace-pre-line">
              {r.mensagem}
            </p>
          </div>
        </div>

        {/* Rodapé fixo na base do card: Data + Ações administrativas */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 mt-4 border-t border-slate-100">
          <span className="text-xs font-medium text-[#64748b]">
            Publicado em {formatarData(r.data_criacao)}
          </span>
          {podeGerir && (
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => abrirEdicao(r)}>
                Editar
              </Button>
              <Button variant="danger" size="sm" onClick={() => setExcluindo(r)}>
                Excluir
              </Button>
            </div>
          )}
        </div>
      </Card>
    );
  }

  const abas = [
    {
      id: "mural",
      rotulo: !podeFiltrarEscopo
        ? "Meus reconhecimentos"
        : ehLiderSemVisaoTotal
          ? "Meus reconhecimentos · Meu setor"
          : "Mural",
    },
    { id: "minhas", rotulo: "Minhas indicações" },
    ...(podeGerir
      ? [
          {
            id: "recebidas",
            rotulo: `Indicações recebidas${recebidas.total ? ` (${recebidas.total})` : ""}`,
          },
        ]
      : ehLiderSemVisaoTotal
        ? [
            {
              id: "recebidas",
              rotulo: `Indicações do setor${recebidas.total ? ` (${recebidas.total})` : ""}`,
            },
          ]
        : []),
  ];

  const opcoesSetoresFiltro = podeGerir ? setores : setoresLiderados;
  const exibirFiltroSetor = podeGerir || (ehLiderSemVisaoTotal && setoresLiderados.length > 1);

  return (
    <div className="p-6 space-y-6 max-w-[1400px] mx-auto">
      {/* Cabeçalho padronizado */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#1e293b]">
            {!podeFiltrarEscopo ? "Meus reconhecimentos" : "Reconhecimentos"}
          </h1>
          <p className="text-sm text-[#64748b] mt-0.5">
            {ehLiderSemVisaoTotal
              ? "Acompanhe seus reconhecimentos e os do setor que você lidera"
              : "Celebre as conquistas de quem faz o Hospital Decós acontecer — individualmente e em equipe"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" onClick={abrirIndicar}>
            Indicar colega ou setor
          </Button>
          {podeGerir && (
            <Button variant="primary" onClick={() => abrirNovoReconhecimento()}>
              + Adicionar Reconhecimento
            </Button>
          )}
        </div>
      </div>

      {/* Barra de Abas padronizada */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Seções de reconhecimentos"
          className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 border border-slate-200 gap-1"
        >
          {abas.map((a) => (
            <button
              key={a.id}
              type="button"
              role="tab"
              aria-selected={aba === a.id}
              onClick={() => setAba(a.id)}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                aba === a.id
                  ? "bg-[#800020] text-white shadow-sm"
                  : "text-[#475569] hover:text-[#1e293b]"
              }`}
            >
              {a.rotulo}
            </button>
          ))}
        </div>

        {aba === "mural" && !carregando && (
          <Badge variant="default">
            {lista.total}{" "}
            {lista.total === 1 ? "reconhecimento publicado" : "reconhecimentos publicados"}
          </Badge>
        )}
      </div>

      {aba === "mural" && (
        <section className="space-y-4" aria-label="Mural de reconhecimentos">
          {/* Barra de Filtros padronizada */}
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                {/* Filtro por tipo de alvo (Público) */}
                <div
                  role="tablist"
                  aria-label="Filtrar reconhecimentos por público"
                  className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-50 border border-slate-200 rounded-full"
                >
                  {CHIPS_ALVO.map((chip) => {
                    const ativo = alvoTipo === chip.value;
                    return (
                      <button
                        key={chip.value || "TODOS_ALVOS"}
                        type="button"
                        role="tab"
                        aria-selected={ativo}
                        onClick={() => {
                          setAlvoTipo(chip.value);
                          setPagina(1);
                        }}
                        className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          ativo
                            ? "bg-[#800020] text-white shadow-xs"
                            : "text-[#475569] hover:bg-slate-200"
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>

                {/* Filtro por tipo (Promoção, Destaque, etc) */}
                <div
                  role="tablist"
                  aria-label="Filtrar reconhecimentos por tipo"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {CHIPS_TIPO_RECONHECIMENTO.map((chip) => {
                    const ativo = tipo === chip.value;
                    return (
                      <button
                        key={chip.value || "TODOS_TIPOS"}
                        type="button"
                        role="tab"
                        aria-selected={ativo}
                        onClick={() => {
                          setTipo(chip.value);
                          setPagina(1);
                        }}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          ativo
                            ? "bg-[#1e293b] text-white shadow-sm"
                            : "bg-slate-100 text-[#475569] hover:bg-slate-200"
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {exibirFiltroSetor && (
                  <div className="w-60">
                    <Select
                      aria-label="Filtrar por setor"
                      value={setor}
                      onChange={(e) => {
                        setSetor(e.target.value);
                        setIdColaborador("");
                        setPagina(1);
                      }}
                      options={[
                        { value: "", label: "Todos os setores" },
                        ...opcoesSetoresFiltro.map((s) => ({ value: s.id_setor, label: s.nome })),
                      ]}
                    />
                  </div>
                )}

                {podeFiltrarEscopo && (
                  <div className="w-60">
                    <Select
                      aria-label="Filtrar por colaborador"
                      value={idColaborador}
                      onChange={(e) => {
                        setIdColaborador(e.target.value);
                        setPagina(1);
                      }}
                      options={[
                        {
                          value: "",
                          label: ehLiderSemVisaoTotal ? "Todos do setor" : "Todos os colaboradores",
                        },
                        ...colaboradoresFiltro.map((c) => ({
                          value: String(c.id_usuario),
                          label: c.nome,
                        })),
                      ]}
                    />
                  </div>
                )}

                {(tipo || setor || alvoTipo || idColaborador) && (
                  <Button variant="secondary" size="sm" onClick={limparFiltrosMural}>
                    Limpar filtros
                  </Button>
                )}
              </div>
            </div>
          </Card>

          {destacado && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#800020]">
                  Reconhecimento da notificação
                </p>
                <button
                  type="button"
                  onClick={limparDestaque}
                  className="text-xs font-semibold text-[#800020] underline cursor-pointer"
                >
                  Dispensar
                </button>
              </div>
              <CartaoReconhecimento r={destacado} realce />
            </div>
          )}

          {erroLista ? (
            <ErrorBanner message={erroLista} onRetry={carregarMural} />
          ) : carregando ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" aria-busy="true">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Card key={i} className="space-y-3">
                  <div className="flex items-center gap-3">
                    <Skeleton width="44px" height="44px" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton width="70%" height="16px" />
                      <Skeleton width="50%" height="12px" />
                    </div>
                  </div>
                  <Skeleton width="85%" height="20px" />
                  <Skeleton width="100%" height="64px" />
                </Card>
              ))}
            </div>
          ) : lista.itens.length === 0 ? (
            <Card>
              <EmptyState
                title={
                  !podeFiltrarEscopo
                    ? "Você ainda não recebeu reconhecimentos."
                    : "Nenhum reconhecimento publicado ainda"
                }
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
              {lista.itens.map((r) => (
                <CartaoReconhecimento key={r.id_reconhecimento} r={r} />
              ))}
            </div>
          )}

          {lista.total > TAMANHO && (
            <div className="flex justify-center pt-2">
              <Pagination
                pagina={pagina}
                tamanho={TAMANHO}
                total={lista.total}
                onPageChange={setPagina}
              />
            </div>
          )}
        </section>
      )}

      {aba === "minhas" && (
        <section className="space-y-4" aria-label="Minhas indicações">
          {erroInd ? (
            <ErrorBanner message={erroInd} onRetry={carregarIndicacoes} />
          ) : carregandoInd ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {[1, 2].map((i) => (
                <Card key={i} className="space-y-3">
                  <Skeleton width="60%" height="18px" />
                  <Skeleton width="100%" height="48px" />
                </Card>
              ))}
            </div>
          ) : minhas.length === 0 ? (
            <Card>
              <EmptyState
                title="Você ainda não indicou ninguém ou setor"
                description="Use “Indicar colega ou setor” para sugerir um reconhecimento ao RH."
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
              {minhas.map((i) => {
                const isSetor = i.alvo_tipo === "SETOR" || (!i.indicado && i.setor);
                return (
                  <Card
                    key={i.id_indicacao}
                    className="flex flex-col justify-between h-full space-y-3"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {isSetor ? (
                            <div
                              aria-hidden="true"
                              className="w-10 h-10 rounded-xl flex items-center justify-center text-base font-bold bg-[#eff6ff] text-[#1d4ed8] border border-[#bfdbfe] shrink-0"
                            >
                              🏢
                            </div>
                          ) : (
                            <div
                              aria-hidden="true"
                              className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold bg-[#fff5f5] text-[#800020] border border-[#f1c5cf] shrink-0"
                            >
                              {iniciais(i.indicado?.nome)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-sm font-bold text-[#1e293b] truncate">
                                {isSetor ? i.setor?.nome : i.indicado?.nome}
                              </p>
                              {isSetor && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                  Setor
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#64748b]">
                              {isSetor ? "Indicação de Setor" : i.indicado?.cargo || "Colaborador"} · Enviada em {formatarData(i.data_indicacao)}
                            </p>
                          </div>
                        </div>
                        <Badge variant={VARIANTE_STATUS[i.status] || "default"}>
                          {ROTULO_STATUS_INDICACAO[i.status]}
                        </Badge>
                      </div>
                      <p className="text-sm text-[#475569] leading-relaxed rounded-lg bg-slate-50 border border-slate-100 p-3 whitespace-pre-line">
                        {i.motivo}
                      </p>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      )}

      {aba === "recebidas" && (podeGerir || ehLiderSemVisaoTotal) && (
        <section
          className="space-y-4"
          aria-label={podeGerir ? "Indicações recebidas" : "Indicações do setor"}
        >
          {erroInd ? (
            <ErrorBanner message={erroInd} onRetry={carregarIndicacoes} />
          ) : carregandoInd ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {[1, 2].map((i) => (
                <Card key={i} className="space-y-3">
                  <Skeleton width="60%" height="18px" />
                  <Skeleton width="100%" height="48px" />
                </Card>
              ))}
            </div>
          ) : recebidas.itens.length === 0 ? (
            <Card>
              <EmptyState title="Nenhuma indicação pendente" />
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
              {recebidas.itens.map((i) => {
                const isSetor = i.alvo_tipo === "SETOR" || (!i.indicado && i.setor);
                return (
                  <Card
                    key={i.id_indicacao}
                    className="flex flex-col justify-between h-full space-y-3"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {isSetor ? (
                            <div
                              aria-hidden="true"
                              className="w-10 h-10 rounded-xl flex items-center justify-center text-base font-bold bg-[#eff6ff] text-[#1d4ed8] border border-[#bfdbfe] shrink-0"
                            >
                              🏢
                            </div>
                          ) : (
                            <div
                              aria-hidden="true"
                              className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold bg-[#fff5f5] text-[#800020] border border-[#f1c5cf] shrink-0"
                            >
                              {iniciais(i.indicado?.nome)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-sm font-bold text-[#1e293b] truncate">
                                {isSetor ? i.setor?.nome : i.indicado?.nome}
                              </p>
                              {isSetor && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                  Setor
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#64748b] truncate">
                              Indicado por {i.indicante?.nome} · {formatarData(i.data_indicacao)}
                            </p>
                          </div>
                        </div>
                        <Badge variant={VARIANTE_STATUS[i.status] || "default"}>
                          {ROTULO_STATUS_INDICACAO[i.status] || i.status}
                        </Badge>
                      </div>

                      <p className="text-sm text-[#475569] leading-relaxed rounded-lg bg-slate-50 border border-slate-100 p-3 whitespace-pre-line">
                        {i.motivo}
                      </p>
                    </div>

                    {podeGerir && i.status === "PENDENTE" && (
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => abrirNovoReconhecimento(i)}
                        >
                          Criar reconhecimento
                        </Button>
                        <Button variant="danger" size="sm" onClick={() => setRecusando(i)}>
                          Recusar
                        </Button>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Modal: Indicar um colega ou setor */}
      <Modal
        open={indicarAberto}
        onClose={enviandoIndicacao ? undefined : () => setIndicarAberto(false)}
        title="Indicar colega ou setor"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setIndicarAberto(false)}
              disabled={enviandoIndicacao}
            >
              Cancelar
            </Button>
            <Button variant="primary" onClick={enviarIndicacao} loading={enviandoIndicacao}>
              Enviar indicação
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-[#475569]">
            Sua indicação não é publicada imediatamente: ela vai para a avaliação da equipe de RH.
          </p>

          <div className="space-y-1.5">
            <span className="ui-field__label">Quem você quer indicar?</span>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setAlvoTipoIndicar("COLABORADOR");
                  setErrosIndicar({});
                }}
                className={`py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  alvoTipoIndicar === "COLABORADOR"
                    ? "bg-[#800020] text-white shadow-sm"
                    : "text-[#475569] hover:text-[#1e293b]"
                }`}
              >
                <span>👤</span> Um colega
              </button>
              <button
                type="button"
                onClick={() => {
                  setAlvoTipoIndicar("SETOR");
                  setErrosIndicar({});
                }}
                className={`py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  alvoTipoIndicar === "SETOR"
                    ? "bg-[#800020] text-white shadow-sm"
                    : "text-[#475569] hover:text-[#1e293b]"
                }`}
              >
                <span>🏢</span> Um setor / equipe
              </button>
            </div>
          </div>

          {alvoTipoIndicar === "COLABORADOR" ? (
            <SeletorColega
              selecionado={colegaIndicado}
              onSelecionar={setColegaIndicado}
              erro={errosIndicar.id_indicado}
              excluirIdUsuario={usuarioLogado?.id_usuario}
            />
          ) : (
            <Select
              label="Setor a indicar"
              required
              value={setorIndicado}
              onChange={(e) => setSetorIndicado(e.target.value)}
              error={errosIndicar.id_setor}
              options={[
                { value: "", label: "Selecione o setor da equipe" },
                ...setores.map((s) => ({ value: s.id_setor, label: s.nome })),
              ]}
            />
          )}

          <Textarea
            label="Motivo"
            required
            rows={4}
            maxLength={2000}
            value={motivo}
            error={errosIndicar.motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder={
              alvoTipoIndicar === "SETOR"
                ? "Por que essa equipe / setor merece ser reconhecido?"
                : "Por que esse colega merece ser reconhecido?"
            }
          />
        </div>
      </Modal>

      {/* Modal: Criar / editar reconhecimento (RH e Admin) */}
      <Modal
        open={formAberto}
        onClose={salvando ? undefined : () => setFormAberto(false)}
        title={editando ? "Editar reconhecimento" : "Adicionar reconhecimento"}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setFormAberto(false)}
              disabled={salvando}
            >
              Cancelar
            </Button>
            <Button variant="primary" onClick={salvarReconhecimento} loading={salvando}>
              {editando ? "Salvar alterações" : "Publicar"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {!editando && !idIndicacao && (
            <div className="space-y-1.5">
              <span className="ui-field__label">Público do reconhecimento</span>
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setFormAlvoTipo("COLABORADOR");
                    setErrosForm({});
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    formAlvoTipo === "COLABORADOR"
                      ? "bg-[#800020] text-white shadow-sm"
                      : "text-[#475569] hover:text-[#1e293b]"
                  }`}
                >
                  <span>👤</span> Colaborador individual
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormAlvoTipo("SETOR");
                    setErrosForm({});
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    formAlvoTipo === "SETOR"
                      ? "bg-[#800020] text-white shadow-sm"
                      : "text-[#475569] hover:text-[#1e293b]"
                  }`}
                >
                  <span>🏢</span> Setor / Equipe inteira
                </button>
              </div>
            </div>
          )}

          {(editando || idIndicacao) && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-[#475569]">
              <strong>Alvo do reconhecimento: </strong>
              {formAlvoTipo === "SETOR"
                ? `🏢 Setor: ${setores.find((s) => String(s.id_setor) === String(formSetor))?.nome || editando?.setor?.nome || "Setor"}`
                : `👤 Colaborador: ${colaborador?.nome || editando?.colaborador?.nome}`}
            </div>
          )}

          {!editando && !idIndicacao && (
            <>
              {formAlvoTipo === "COLABORADOR" ? (
                <SeletorColega
                  selecionado={colaborador}
                  onSelecionar={setColaborador}
                  erro={errosForm.id_colaborador}
                />
              ) : (
                <Select
                  label="Setor a reconhecer"
                  required
                  value={formSetor}
                  onChange={(e) => setFormSetor(e.target.value)}
                  error={errosForm.id_setor}
                  options={[
                    { value: "", label: "Selecione o setor da equipe" },
                    ...setores.map((s) => ({ value: s.id_setor, label: s.nome })),
                  ]}
                />
              )}
            </>
          )}

          <Select
            label="Tipo"
            required
            value={formTipo}
            onChange={(e) => setFormTipo(e.target.value)}
            options={TIPOS_RECONHECIMENTO}
          />
          <Input
            label="Título"
            required
            maxLength={200}
            value={formTitulo}
            error={errosForm.titulo}
            onChange={(e) => setFormTitulo(e.target.value)}
            placeholder={
              formAlvoTipo === "SETOR"
                ? "Ex.: Setor Destaque do Mês / Parabéns à Equipe"
                : "Ex.: Profissional destaque do mês"
            }
          />
          <Textarea
            label="Mensagem"
            required
            rows={4}
            maxLength={2000}
            value={formMensagem}
            error={errosForm.mensagem}
            onChange={(e) => setFormMensagem(e.target.value)}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(excluindo)}
        title="Excluir reconhecimento"
        message={`Excluir o reconhecimento "${excluindo?.titulo}"? A notificação correspondente também será removida.`}
        confirmLabel="Excluir"
        variant="danger"
        loading={processando}
        onConfirm={confirmarExclusao}
        onCancel={() => setExcluindo(null)}
      />
      <ConfirmDialog
        open={Boolean(recusando)}
        title="Recusar indicação"
        message={`Recusar a indicação de ${recusando?.alvo_tipo === "SETOR" ? `Setor: ${recusando?.setor?.nome}` : recusando?.indicado?.nome}? O indicante verá o status "Recusada".`}
        confirmLabel="Recusar"
        variant="danger"
        loading={processando}
        onConfirm={confirmarRecusa}
        onCancel={() => setRecusando(null)}
      />
    </div>
  );
}
