import { useEffect, useRef } from "react";

export const EVENTO_NOVA_NOTIFICACAO = "decos:nova-notificacao";

export function notificarNovaAtualizacao() {
  window.dispatchEvent(new CustomEvent(EVENTO_NOVA_NOTIFICACAO));
}

/**
 * Reexecuta `callback` periodicamente, ao focar/voltar para a aba
 * e quando uma nova notificação é detectada, sem exigir refresh manual.
 */
export function useAutoAtualizacao(callback, { intervaloMs = 30000, ativo = true } = {}) {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    if (!ativo) return undefined;

    const executarSeVisivel = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        callbackRef.current();
      }
    };

    const timer = intervaloMs > 0 ? window.setInterval(executarSeVisivel, intervaloMs) : null;
    window.addEventListener("focus", executarSeVisivel);
    document.addEventListener("visibilitychange", executarSeVisivel);
    window.addEventListener(EVENTO_NOVA_NOTIFICACAO, executarSeVisivel);

    return () => {
      if (timer !== null) clearInterval(timer);
      window.removeEventListener("focus", executarSeVisivel);
      document.removeEventListener("visibilitychange", executarSeVisivel);
      window.removeEventListener(EVENTO_NOVA_NOTIFICACAO, executarSeVisivel);
    };
  }, [intervaloMs, ativo]);
}
