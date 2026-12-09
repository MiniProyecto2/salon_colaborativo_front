import { useCallback, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import AccionesAcceso from "./AccionesAcceso";
import Icon from "./Icon";
import Logo from "./Logo";
import MobileDrawer from "./MobileDrawer";
import SelectorTema from "./SelectorTema";

const enlaceNav = ({ isActive }: { isActive: boolean }) =>
  `min-h-[44px] px-3 inline-flex items-center font-label text-sm rounded-lg transition-colors ${
    isActive ? "text-primary font-semibold" : "text-on-surface-variant hover:text-on-surface"
  }`;

export default function PublicHeader() {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const botonMenuRef = useRef<HTMLButtonElement>(null);
  const cerrar = useCallback(() => setMenuAbierto(false), []);

  return (
    <header className="sticky top-0 z-40 w-full bg-surface-container-lowest/95 backdrop-blur-md shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
      <div className="min-h-16 md:h-20 max-w-[1200px] mx-auto px-margin-mobile md:px-margin flex items-center justify-between gap-space-xs lg:gap-space-md">
        <div className="flex min-w-0 items-center gap-space-xs">
          <button
            ref={botonMenuRef}
            type="button"
            aria-label="Abrir menú"
            aria-expanded={menuAbierto}
            aria-haspopup="dialog"
            onClick={() => setMenuAbierto(true)}
            className="md:hidden min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center rounded-lg text-on-surface hover:bg-surface-container"
          >
            <Icon name="menu" className="text-[24px]" />
          </button>
          <Logo to="/" />
        </div>

        <div className="flex shrink-0 items-center gap-space-xs lg:gap-space-sm">
          <nav aria-label="Navegación principal" className="hidden md:flex items-center gap-space-xs lg:gap-space-sm">
            <NavLink to="/ayuda" className={enlaceNav}>Ayuda</NavLink>
            <AccionesAcceso />
          </nav>
          <SelectorTema />
        </div>
      </div>

      <MobileDrawer abierto={menuAbierto} onCerrar={cerrar} origenRef={botonMenuRef} />
    </header>
  );
}
