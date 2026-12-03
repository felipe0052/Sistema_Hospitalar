const TAGS_HTML_PERMITIDAS = new Set([
  "p",
  "br",
  "b",
  "strong",
  "i",
  "em",
  "ul",
  "ol",
  "li",
  "a",
]);

const TAGS_DESCARTAR_CONTEUDO = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "svg",
  "math",
  "template",
]);

/**
 * Valida que uma URL externa usa apenas http:// ou https:// (bloqueia javascript:, data:, vbscript:).
 */
export function urlHttpSegura(url) {
  if (typeof url !== "string") return null;
  const limpa = url.replace(/[\u0000-\u001F\u007F]+/g, "").trim();
  if (!limpa) return null;
  try {
    const parsed = new URL(limpa);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Valida que a URL de autorização OAuth pertence estritamente ao domínio oficial do Google Accounts.
 */
export function urlGoogleOAuthSegura(url) {
  const segura = urlHttpSegura(url);
  if (!segura) return null;
  try {
    const parsed = new URL(segura);
    if (parsed.protocol === "https:" && parsed.hostname === "accounts.google.com") {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizarHrefAviso(rawHref) {
  if (typeof rawHref !== "string") return null;
  const limpa = rawHref.replace(/[\u0000-\u001F\u007F]+/g, "").trim();
  if (!limpa) return null;
  if (limpa.startsWith("/") && !limpa.startsWith("//")) {
    return { href: limpa, externo: false };
  }
  if (/^mailto:[^\s<>"]+$/i.test(limpa)) {
    return { href: limpa, externo: false };
  }
  const httpSegura = urlHttpSegura(limpa);
  if (httpSegura) {
    return { href: httpSegura, externo: true };
  }
  return null;
}

function limparNoDom(no, docDestino) {
  if (no.nodeType === Node.TEXT_NODE) {
    return docDestino.createTextNode(no.textContent || "");
  }
  if (no.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const tag = no.tagName.toLowerCase();
  if (TAGS_DESCARTAR_CONTEUDO.has(tag)) {
    return null;
  }

  if (!TAGS_HTML_PERMITIDAS.has(tag)) {
    const frag = docDestino.createDocumentFragment();
    for (const filho of Array.from(no.childNodes)) {
      const limpo = limparNoDom(filho, docDestino);
      if (limpo) frag.appendChild(limpo);
    }
    return frag;
  }

  const el = docDestino.createElement(tag);
  if (tag === "a") {
    const info = sanitizarHrefAviso(no.getAttribute("href") || "");
    if (info) {
      el.setAttribute("href", info.href);
      if (info.externo) {
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noopener noreferrer");
      }
    }
  }

  if (tag !== "br") {
    for (const filho of Array.from(no.childNodes)) {
      const limpo = limparNoDom(filho, docDestino);
      if (limpo) el.appendChild(limpo);
    }
  }
  return el;
}

/**
 * Sanitizador HTML baseado em DOMParser com allowlist estrita de tags e atributos (defesa contra XSS).
 */
export function sanitizarHtmlSeguro(html = "") {
  const bruto = String(html || "");
  if (!bruto.trim()) return "";

  if (typeof DOMParser === "undefined" || typeof document === "undefined") {
    return bruto.replace(/[&<>"']/g, (ch) => {
      const mapa = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
      return mapa[ch] || ch;
    });
  }

  const parser = new DOMParser();
  const parsed = parser.parseFromString(bruto, "text/html");
  const container = document.createElement("div");

  for (const filho of Array.from(parsed.body.childNodes)) {
    const limpo = limparNoDom(filho, document);
    if (limpo) container.appendChild(limpo);
  }
  return container.innerHTML;
}
