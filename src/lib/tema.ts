export type PreferenciaTema = "sistema" | "claro" | "oscuro";

const claveTema = "salon-tema";
const preferenciaSistema = window.matchMedia("(prefers-color-scheme: dark)");
const suscriptores = new Set<() => void>();

function normalizarTema(valor: string | null): PreferenciaTema {
  return valor === "claro" || valor === "oscuro" ? valor : "sistema";
}

function leerTema(): PreferenciaTema {
  try {
    return normalizarTema(window.localStorage.getItem(claveTema));
  } catch {
    return "sistema";
  }
}

let preferencia = leerTema();

function aplicarTema() {
  const oscuro = preferencia === "oscuro" || (preferencia === "sistema" && preferenciaSistema.matches);
  document.documentElement.dataset.tema = oscuro ? "oscuro" : "claro";
  suscriptores.forEach(notificar => notificar());
}

function actualizarPreferencia(nueva: PreferenciaTema) {
  preferencia = nueva;
  aplicarTema();
}

aplicarTema();
preferenciaSistema.addEventListener("change", aplicarTema);
window.addEventListener("storage", evento => {
  if (evento.key === claveTema || evento.key === null) actualizarPreferencia(leerTema());
});

export function cambiarTema(nueva: string) {
  const tema = normalizarTema(nueva);
  try {
    if (tema === "sistema") window.localStorage.removeItem(claveTema);
    else window.localStorage.setItem(claveTema, tema);
  } catch {
    // La selección sigue activa en esta pestaña si el almacenamiento está bloqueado.
  }
  actualizarPreferencia(tema);
}

export const esTemaOscuro = () => document.documentElement.dataset.tema === "oscuro";

export function suscribirTema(notificar: () => void) {
  suscriptores.add(notificar);
  return () => { suscriptores.delete(notificar); };
}
