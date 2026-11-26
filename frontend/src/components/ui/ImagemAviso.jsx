import React, { useEffect, useState } from "react";
import { obterImagemAvisoUrlBlob, urlImagemAviso } from "../../api/avisos";

/**
 * Renderiza a imagem de capa de um aviso quando disponível.
 * Avisos expirados ou setorizados usam requisição autenticada (blob).
 */
export default function ImagemAviso({ aviso, alt, className, prioritaria = false }) {
  const [src, setSrc] = useState(null);
  const precisaToken = Boolean(aviso?.expirado || aviso?.setor);

  useEffect(() => {
    if (!aviso?.tem_imagem) {
      setSrc(null);
      return undefined;
    }
    if (!precisaToken) {
      setSrc(urlImagemAviso(aviso));
      return undefined;
    }
    let cancelado = false;
    let urlBlob = null;
    obterImagemAvisoUrlBlob(aviso.id_aviso)
      .then((url) => {
        if (cancelado) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        urlBlob = url;
        setSrc(url);
      })
      .catch(() => setSrc(null));
    return () => {
      cancelado = true;
      if (urlBlob) URL.revokeObjectURL(urlBlob);
    };
  }, [aviso, precisaToken]);

  if (!src) return null;
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading={prioritaria ? undefined : "lazy"}
      decoding="async"
    />
  );
}
