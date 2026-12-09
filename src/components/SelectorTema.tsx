import { useSyncExternalStore } from "react";
import { cambiarTema, esTemaOscuro, suscribirTema } from "../lib/tema";
import Icon from "./Icon";

export default function SelectorTema() {
  const oscuro = useSyncExternalStore(suscribirTema, esTemaOscuro);

  return (
    <button type="button" role="switch" aria-label="Modo oscuro" aria-checked={oscuro}
      title={oscuro ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      onClick={() => cambiarTema(oscuro ? "claro" : "oscuro")}
      className="inline-flex min-h-11 shrink-0 items-center rounded-full">
      <span className="relative grid h-9 w-[4.25rem] grid-cols-2 items-center justify-items-center rounded-full border border-outline bg-surface-container-high">
        <span aria-hidden="true" className={`absolute inset-y-0 left-0 grid w-1/2 place-items-center transition-transform ${oscuro ? "translate-x-full" : ""}`}>
          <span className="size-7 rounded-full bg-primary" />
        </span>
        <Icon name="light_mode" className={`relative text-[18px] ${oscuro ? "text-on-surface-variant" : "text-on-primary"}`} />
        <Icon name="dark_mode" className={`relative text-[18px] ${oscuro ? "text-on-primary" : "text-on-surface-variant"}`} />
      </span>
    </button>
  );
}
