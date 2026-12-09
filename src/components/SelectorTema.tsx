import { useSyncExternalStore } from "react";
import { cambiarTema, obtenerTema, suscribirTema } from "../lib/tema";

export default function SelectorTema() {
  const tema = useSyncExternalStore(suscribirTema, obtenerTema);

  return (
    <select aria-label="Tema de apariencia" value={tema} onChange={evento => cambiarTema(evento.target.value)}
      className="min-h-11 shrink-0 rounded-lg border border-outline bg-surface-container-lowest px-2 text-sm text-on-surface hover:bg-surface-container-low">
      <option value="sistema">Sistema</option>
      <option value="claro">Claro</option>
      <option value="oscuro">Oscuro</option>
    </select>
  );
}
