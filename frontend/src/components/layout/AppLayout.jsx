import React, { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import AniversarioPopup from "./AniversarioPopup";
import Header from "./Header";
import Sidebar from "./Sidebar";

const STORAGE_KEY = "decos.menu.aberto";

function telaEstreita() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 767px)").matches;
}

function menuInicial() {
  if (telaEstreita()) return false;
  try {
    const salvo = localStorage.getItem(STORAGE_KEY);
    return salvo === "1";
  } catch {
    return false;
  }
}

export function AppLayout() {
  const [menuAberto, setMenuAberto] = useState(menuInicial);
  const localizacao = useLocation();

  useEffect(() => {
    if (telaEstreita()) return;
    try {
      localStorage.setItem(STORAGE_KEY, menuAberto ? "1" : "0");
    } catch {
      /* storage bloqueado */
    }
  }, [menuAberto]);

  useEffect(() => {
    if (telaEstreita()) {
      setMenuAberto(false);
    }
  }, [localizacao.pathname]);

  useEffect(() => {
    function aoRedimensionar() {
      if (telaEstreita()) {
        setMenuAberto(false);
      }
    }
    function aoTeclar(e) {
      if (e.key === "Escape" && telaEstreita()) {
        setMenuAberto(false);
      }
    }
    window.addEventListener("resize", aoRedimensionar);
    window.addEventListener("keydown", aoTeclar);
    return () => {
      window.removeEventListener("resize", aoRedimensionar);
      window.removeEventListener("keydown", aoTeclar);
    };
  }, []);

  function fecharMenuMobile() {
    if (telaEstreita()) setMenuAberto(false);
  }

  return (
    <div
      className="flex flex-col h-full overflow-hidden"
      style={{
        fontFamily: "var(--font-family-sans)",
        backgroundColor: "var(--color-bg-app)",
      }}
    >
      <Header menuAberto={menuAberto} onAlternarMenu={() => setMenuAberto((v) => !v)} />
      <div className="relative flex flex-1 overflow-hidden">
        {menuAberto && (
          <button
            type="button"
            className="fixed inset-0 top-16 z-30 border-0 cursor-pointer bg-slate-900/40 md:hidden"
            aria-label="Fechar menu de navegação"
            onClick={() => setMenuAberto(false)}
          />
        )}
        <div
          id="menu-lateral"
          className={
            "z-40 overflow-hidden bg-white fixed top-16 left-0 bottom-0 w-60 max-w-[85vw] transition-transform duration-200 ease-out md:static md:top-auto md:left-auto md:bottom-auto md:max-w-none md:h-auto md:translate-x-0 md:flex md:flex-shrink-0 md:transition-[width] " +
            (menuAberto
              ? "translate-x-0 shadow-xl md:shadow-none md:w-60"
              : "-translate-x-full md:translate-x-0 md:w-0")
          }
          aria-hidden={!menuAberto}
          inert={!menuAberto}
        >
          <Sidebar onNavegar={fecharMenuMobile} />
        </div>
        <main className="flex-1 overflow-y-auto min-w-0 pb-24 md:pb-0">
          <Outlet />
        </main>
      </div>
      <AniversarioPopup />
    </div>
  );
}

export default AppLayout;
