import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { listarAniversariantesMes } from "../../api/aniversariantes";
import { listarEventos } from "../../api/eventos";
import { obterDashboard } from "../../api/dashboard";
import { ROTULO_TIPO_RECONHECIMENTO, listarReconhecimentos } from "../../api/reconhecimentos";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  MiniCalendario,
  Skeleton,
} from "../../components/ui";
import ImagemAviso from "../../components/ui/ImagemAviso";
import { useAuth } from "../../contexts/AuthContext";
import { useAutoAtualizacao } from "../../hooks/useAutoAtualizacao";
import { formatarData } from "../../utils/date";

const CATEGORIA_AVISO_LABELS = {
  NOTICIA: "Notícia",
  COMUNICADO: "Comunicado",
  PROMOCAO: "Promoção",
  MUDANCA_SETOR: "Mudança de Setor",
  DESTAQUE_CORPORATIVO: "Destaque Corporativo",
};

const CATEGORIA_AVISO_BADGE_VARIANT = {
  NOTICIA: "primary",
  COMUNICADO: "info",
  PROMOCAO: "ativo",
  MUDANCA_SETOR: "warning",
  DESTAQUE_CORPORATIVO: "primary",
};

const CATEGORIA_EVENTO_LABELS = {
  TREINAMENTO: "Treinamento",
  ACAO_INTERNA: "Ação Interna",
  INSTITUCIONAL: "Institucional",
  OUTRO: "Outro",
};

function obterSaudacaoHorario(data = new Date()) {
  const hora = data.getHours();
  if (hora < 12) return "Bom dia";
  if (hora < 18) return "Boa tarde";
  return "Boa noite";
}

function formatarDataExtenso(data = new Date()) {
  try {
    const diaSemana = data.toLocaleDateString("pt-BR", { weekday: "long" });
    return `${diaSemana}, ${formatarData(data)}`;
  } catch {
    return formatarData(data);
  }
}

function useAniversariantesMes(autenticado, idUsuario) {
  const hoje = new Date();
  const [lista, setLista] = useState([]);
  useEffect(() => {
    if (!autenticado) {
      setLista([]);
      return;
    }
    listarAniversariantesMes(hoje.getMonth() + 1)
      .then((l) => setLista(l || []))
      .catch(() => setLista([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autenticado, idUsuario]);
  return lista;
}

export default function Dashboard() {
  const { usuario, autenticado, temPerfil } = useAuth();
  const [reconhecimentosRecentes, setReconhecimentosRecentes] = useState([]);

  useEffect(() => {
    if (!autenticado) {
      setReconhecimentosRecentes([]);
      return;
    }
    listarReconhecimentos({ tamanho: 3 })
      .then((dados) => setReconhecimentosRecentes(dados?.itens || []))
      .catch(() => setReconhecimentosRecentes([]));
  }, [autenticado, usuario?.id_usuario]);
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [indiceDestaque, setIndiceDestaque] = useState(0);
  const [destaquePausado, setDestaquePausado] = useState(false);
  const aniversariantesMes = useAniversariantesMes(autenticado, usuario?.id_usuario);
  const [diaAniv, setDiaAniv] = useState(null);
  const hojeCal = new Date();
  const diasComAniv = useMemo(() => new Set(aniversariantesMes.map((a) => a.dia)), [aniversariantesMes]);
  const aniversariantesDoDiaSel = aniversariantesMes.filter((a) => a.dia === diaAniv);
  const [eventosMes, setEventosMes] = useState([]);
  useEffect(() => {
    listarEventos({ mes: hojeCal.getMonth() + 1, ano: hojeCal.getFullYear() })
      .then((l) => setEventosMes(l || []))
      .catch(() => setEventosMes([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autenticado, usuario?.id_usuario]);
  const diasComEvento = useMemo(
    () => new Set(eventosMes.map((ev) => new Date(ev.data_inicio).getDate())),
    [eventosMes],
  );
  const eventosDoDiaSel = eventosMes.filter((ev) => new Date(ev.data_inicio).getDate() === diaAniv);

  const carregarDashboard = useCallback(async ({ silencioso = false } = {}) => {
    if (!silencioso) setCarregando(true);
    setErro("");
    try {
      const resposta = await obterDashboard();
      setDados(resposta || {});
      if (!silencioso) setIndiceDestaque(0);
    } catch (err) {
      if (!silencioso) {
        setErro(err?.mensagem || "Não foi possível carregar os dados do painel inicial.");
      }
    } finally {
      if (!silencioso) setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregarDashboard();
  }, [carregarDashboard, autenticado, usuario?.id_usuario]);

  useAutoAtualizacao(() => carregarDashboard({ silencioso: true }), { intervaloMs: 30000 });

  const saudacao = useMemo(() => obterSaudacaoHorario(), []);
  const dataAtualExtenso = useMemo(() => formatarDataExtenso(), []);
  const primeiroNome = usuario?.nome?.split(" ")[0] || "Colaborador";

  const avisosDestaque = Array.isArray(dados?.avisos_destaque) ? dados.avisos_destaque : [];
  const ultimosAvisos = Array.isArray(dados?.ultimos_avisos) ? dados.ultimos_avisos : [];
  const proximosEventos = Array.isArray(dados?.proximos_eventos) ? dados.proximos_eventos : [];
  const aniversariantesHoje = Array.isArray(dados?.aniversariantes_hoje)
    ? dados.aniversariantes_hoje
    : [];
  const totalAniversariantesMes =
    typeof dados?.total_aniversariantes_mes === "number"
      ? dados.total_aniversariantes_mes
      : aniversariantesHoje.length;

  const totalDestaques = avisosDestaque.length;
  const destaqueAtual =
    totalDestaques > 0 ? avisosDestaque[indiceDestaque % totalDestaques] : null;

  // Rotação automática do carrossel de destaques a cada 5 segundos
  useEffect(() => {
    if (totalDestaques <= 1 || destaquePausado) return;

    const temporizador = setInterval(() => {
      setIndiceDestaque((prev) => (prev + 1) % totalDestaques);
    }, 5000);

    return () => clearInterval(temporizador);
  }, [totalDestaques, destaquePausado, indiceDestaque]);

  return (
    <div className="p-6 space-y-6 max-w-[1400px] mx-auto">
      {/* Cabeçalho com Saudação personalizada e Data atual */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#1e293b]">
            {saudacao}, {primeiroNome}
          </h1>
          <p className="text-sm text-[#64748b] mt-0.5 capitalize">
            {dataAtualExtenso} · Intranet Corporativa do Hospital Decós
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {autenticado && temPerfil("ADMIN", "RH", "MARKETING") && (
            <Link to="/avisos">
              <Button variant="secondary" size="sm">
                Gerenciar Avisos
              </Button>
            </Link>
          )}
          {autenticado && temPerfil("ADMIN", "RH") && (
            <Link to="/admin/usuarios">
              <Button variant="primary" size="sm">
                Gerenciar Usuários e Acesso
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Banner de Erro com botão Tentar novamente */}
      {erro && <ErrorBanner message={erro} onRetry={carregarDashboard} />}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
        {/* Coluna Esquerda: Bloco de Destaques + Feed de Notícias Recentes */}
        <div className="space-y-6">
          {/* Bloco de Destaques */}
          <section aria-label="Destaques corporativos" className="space-y-2.5">
            {carregando ? (
              <Card className="destaque-banner destaque-banner--carousel">
                <div className="flex items-center justify-between">
                  <Skeleton width="160px" height="1.5rem" />
                  <Skeleton width="60px" height="1rem" />
                </div>
                <div className="space-y-3 my-auto py-2">
                  <Skeleton width="75%" height="2rem" />
                  <Skeleton width="100%" height="3.5rem" />
                </div>
                <div className="pt-3 flex items-center justify-between border-t border-slate-100/30">
                  <Skeleton width="140px" height="1rem" />
                  <Skeleton width="120px" height="1.5rem" />
                </div>
              </Card>
            ) : destaqueAtual ? (
              <Card
                className="destaque-banner destaque-banner--carousel"
                onMouseEnter={() => setDestaquePausado(true)}
                onMouseLeave={() => setDestaquePausado(false)}
                onFocus={() => setDestaquePausado(true)}
                onBlur={() => setDestaquePausado(false)}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full destaque-banner__pill">
                      ★ Destaque Corporativo
                    </span>
                    {destaqueAtual.setor && (
                      <Badge variant="info">{destaqueAtual.setor.nome}</Badge>
                    )}
                    {destaqueAtual.prioridade === "URGENTE" && (
                      <Badge variant="inativo">⚠ URGENTE</Badge>
                    )}
                    <span className="text-xs text-[#64748b] font-medium">
                      {CATEGORIA_AVISO_LABELS[destaqueAtual.categoria] || destaqueAtual.categoria}
                    </span>
                  </div>
                  {avisosDestaque.length > 1 && (
                    <div className="flex items-center gap-1.5" aria-label="Navegação do carrossel">
                      <button
                        type="button"
                        onClick={() =>
                          setIndiceDestaque(
                            (prev) => (prev - 1 + avisosDestaque.length) % avisosDestaque.length
                          )
                        }
                        aria-label="Destaque anterior"
                        title="Destaque anterior"
                        className="destaque-banner__nav-btn"
                      >
                        ‹
                      </button>
                      {avisosDestaque.map((item, idx) => {
                        const ativo = idx === (indiceDestaque % avisosDestaque.length);
                        return (
                          <button
                            key={item.id_aviso}
                            type="button"
                            onClick={() => setIndiceDestaque(idx)}
                            aria-label={`Ver destaque ${idx + 1}`}
                            aria-current={ativo ? "true" : undefined}
                            className={`h-2.5 rounded-full transition-all duration-300 cursor-pointer ${
                              ativo
                                ? "w-6 bg-[#800020]"
                                : "w-2.5 bg-[#800020]/25 hover:bg-[#800020]/50"
                            }`}
                          />
                        );
                      })}
                      <button
                        type="button"
                        onClick={() =>
                          setIndiceDestaque((prev) => (prev + 1) % avisosDestaque.length)
                        }
                        aria-label="Próximo destaque"
                        title="Próximo destaque"
                        className="destaque-banner__nav-btn"
                      >
                        ›
                      </button>
                    </div>
                  )}
                </div>

                <div
                  key={destaqueAtual.id_aviso}
                  className="destaque-banner__conteudo flex-1 flex flex-col justify-between mt-3 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                    {destaqueAtual.tem_imagem && (
                      <ImagemAviso
                        aviso={destaqueAtual}
                        alt={destaqueAtual.titulo}
                        prioritaria
                        className="w-full sm:w-56 h-36 object-cover rounded-lg shrink-0 sm:order-2"
                      />
                    )}
                    <div className="space-y-2.5 flex-1 min-w-0 sm:order-1">
                      <h2 className="text-lg md:text-xl font-bold text-[#1e293b] leading-snug">
                        <Link
                          to={`/avisos/${destaqueAtual.id_aviso}`}
                          className="hover:underline text-[#1e293b]"
                        >
                          {destaqueAtual.titulo}
                        </Link>
                      </h2>

                      <p className="text-sm text-[#475569] leading-relaxed line-clamp-3">
                        {destaqueAtual.resumo}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748b] destaque-banner__footer">
                    <span>Por {destaqueAtual.autor?.nome || "Comunicação Institucional"}</span>
                    <Link
                      to={`/avisos/${destaqueAtual.id_aviso}`}
                      className="inline-flex items-center gap-1 destaque-banner__cta"
                    >
                      Ler comunicado completo →
                    </Link>
                  </div>
                </div>
              </Card>
            ) : null}
          </section>

          {/* Feed de Notícias Recentes */}
          <section aria-label="Notícias e comunicados recentes" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#1e293b]">
                Últimos Avisos e Comunicados
              </h2>
              <Link
                to="/avisos"
                className="text-xs font-semibold text-[#800020] hover:underline"
              >
                Ver todas as notícias →
              </Link>
            </div>

            {carregando ? (
              <div className="space-y-3">
                {[1, 2, 3].map((n) => (
                  <Card key={n} className="space-y-2">
                    <Skeleton width="110px" height="1.25rem" />
                    <Skeleton width="75%" height="1.5rem" />
                    <Skeleton width="100%" height="2.25rem" />
                  </Card>
                ))}
              </div>
            ) : ultimosAvisos.length === 0 ? (
              <Card>
                <EmptyState title="Não há avisos no momento" />
              </Card>
            ) : (
              <div className="space-y-3">
                {ultimosAvisos.map((aviso) => (
                  <Card
                    key={aviso.id_aviso}
                    className="space-y-1.5 hover:shadow-sm transition-shadow"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Badge variant={CATEGORIA_AVISO_BADGE_VARIANT[aviso.categoria] || "default"}>
                          {CATEGORIA_AVISO_LABELS[aviso.categoria] || aviso.categoria}
                        </Badge>
                        {aviso.setor && <Badge variant="info">{aviso.setor.nome}</Badge>}
                        {aviso.prioridade === "URGENTE" && (
                          <Badge variant="inativo">⚠ URGENTE</Badge>
                        )}
                        {aviso.destaque && <Badge variant="primary">Destaque</Badge>}
                      </div>
                      <span className="text-xs text-[#64748b]">
                        {formatarData(aviso.data_publicacao)}
                      </span>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="space-y-1 flex-1 min-w-0">
                        <h3 className="text-sm font-bold text-[#1e293b]">
                          <Link
                            to={`/avisos/${aviso.id_aviso}`}
                            className="hover:text-[#800020] transition-colors"
                          >
                            {aviso.titulo}
                          </Link>
                        </h3>

                        <p className="text-xs text-[#64748b] leading-relaxed">{aviso.resumo}</p>
                      </div>
                      {aviso.tem_imagem && (
                        <ImagemAviso
                          aviso={aviso}
                          alt={aviso.titulo}
                          className="w-24 h-20 object-cover rounded-lg shrink-0"
                        />
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Coluna Direita: Próximos Eventos + Aniversariantes do Dia */}
        <div className="space-y-6">
          {/* Widget Próximos Eventos */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#1e293b]">Próximos Eventos</h2>
              <Link
                to="/eventos"
                className="text-xs font-semibold text-[#800020] hover:underline"
              >
                Ver calendário →
              </Link>
            </div>

            {carregando ? (
              <div className="space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="flex items-center gap-3">
                    <Skeleton width="44px" height="44px" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton width="90%" height="1rem" />
                      <Skeleton width="60%" height="0.75rem" />
                    </div>
                  </div>
                ))}
              </div>
            ) : proximosEventos.length === 0 ? (
              <p className="text-xs text-[#64748b] py-2">Não há eventos programados</p>
            ) : (
              <div className="space-y-3">
                {proximosEventos.map((ev) => {
                  const dt = new Date(ev.data_inicio);
                  return (
                    <div
                      key={ev.id_evento}
                      className="flex items-start gap-3 pb-3 border-b border-slate-100 last:border-none last:pb-0"
                    >
                      <div className="w-11 py-1.5 rounded-lg bg-[#fff5f5] border border-[#f1c5cf] text-[#800020] text-center flex-shrink-0">
                        <div className="text-base font-black leading-none">
                          {String(dt.getDate()).padStart(2, "0")}
                        </div>
                        <div className="text-[10px] font-bold uppercase mt-0.5">
                          {dt.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="text-[10px] font-bold uppercase text-[#800020]">
                            {CATEGORIA_EVENTO_LABELS[ev.categoria] || ev.categoria}
                          </span>
                        </div>
                        <Link
                          to="/eventos"
                          className="text-xs font-semibold text-[#1e293b] hover:text-[#800020] leading-snug block"
                        >
                          {ev.titulo}
                        </Link>
                        <div className="text-[11px] text-[#64748b] mt-0.5">
                          {formatarData(ev.data_inicio)} · {ev.local || "Local a definir"}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Widget Aniversariantes do Dia (somente logado) */}
          {autenticado && (
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#1e293b]">🎂 Aniversariantes do Dia</h2>
                <Link
                  to="/aniversariantes"
                  className="text-xs font-semibold text-[#800020] hover:underline"
                >
                  Ver mês ({totalAniversariantesMes}) →
                </Link>
              </div>

              {carregando ? (
                <div className="space-y-2.5">
                  <Skeleton width="100%" height="3.25rem" />
                  <Skeleton width="100%" height="3.25rem" />
                </div>
              ) : aniversariantesHoje.length === 0 ? (
                <div className="p-3 rounded-lg bg-slate-50 text-xs text-[#64748b]">
                  Nenhum colaborador aniversariando hoje. Confira os{" "}
                  <Link to="/aniversariantes" className="font-semibold text-[#800020] hover:underline">
                    {totalAniversariantesMes} aniversariantes deste mês
                  </Link>
                  .
                </div>
              ) : (
                <div className="space-y-2.5">
                  {aniversariantesHoje.map((aniv) => (
                    <div
                      key={aniv.id_usuario}
                      className="flex items-center justify-between gap-2 p-3 rounded-xl bg-gradient-to-r from-[#fff5f6] to-white border border-[#f1c5cf]"
                    >
                      <div>
                        <div className="text-xs font-bold text-[#1e293b]">{aniv.nome}</div>
                        <div className="text-[11px] text-[#64748b]">
                          {aniv.cargo || "Colaborador"} ·{" "}
                          {aniv.setor?.nome || "Setor não informado"}
                        </div>
                        <div className="text-[11px] font-medium text-[#800020] mt-0.5">
                          Parabéns pelo seu dia! 🎉
                        </div>
                      </div>
                      <Badge variant="primary">Hoje</Badge>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 space-y-2">
                <MiniCalendario
                  ano={hojeCal.getFullYear()}
                  mes={hojeCal.getMonth() + 1}
                  marcados={diasComAniv}
                  marcadosEventos={diasComEvento}
                  diaSelecionado={diaAniv}
                  onSelecionarDia={setDiaAniv}
                />
                {diaAniv && (
                  <ul className="text-xs text-[#475569] space-y-1">
                    {eventosDoDiaSel.map((ev) => (
                      <li key={`ev-${ev.id_evento}`}>
                        📅 <strong>{ev.titulo}</strong>
                        {ev.local ? ` · ${ev.local}` : ""} ·{" "}
                        {formatarData(ev.data_inicio)} às {new Date(ev.data_inicio).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                      </li>
                    ))}
                    {aniversariantesDoDiaSel.map((a) => (
                      <li key={a.id_usuario}>
                        🎂 <strong>Dia {String(a.dia).padStart(2, "0")}/{String(a.mes).padStart(2, "0")}</strong> · <strong>{a.nome}</strong> · {a.setor?.nome || "Setor não informado"}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          )}

          {/* Widget Reconhecimentos Recentes (somente logado) */}
          {autenticado && (
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#1e293b]">🏆 Reconhecimentos Recentes</h2>
                <Link to="/reconhecimentos" className="text-xs font-semibold text-[#800020] hover:underline">
                  Ver todos →
                </Link>
              </div>
              {reconhecimentosRecentes.length === 0 ? (
                <p className="text-xs text-[#64748b]">Nenhum reconhecimento publicado ainda</p>
              ) : (
                <ul className="space-y-2">
                  {reconhecimentosRecentes.map((r) => (
                    <li key={r.id_reconhecimento}>
                      <Link
                        to={`/reconhecimentos?reconhecimento=${r.id_reconhecimento}`}
                        className="block rounded-lg p-2 hover:bg-slate-50 no-underline"
                      >
                        <span className="block text-xs font-semibold text-[#1e293b]">
                          {r.alvo_tipo === "SETOR" ? `🏢 Setor: ${r.setor?.nome || "Setor"}` : (r.colaborador?.nome || r.setor?.nome || "Reconhecimento")}
                        </span>
                        <span className="block text-xs text-[#475569]">
                          {ROTULO_TIPO_RECONHECIMENTO[r.tipo] || r.tipo} · {r.titulo}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
