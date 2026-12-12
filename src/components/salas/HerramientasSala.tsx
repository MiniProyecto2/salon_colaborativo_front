import { useEffect, useState, type FormEvent } from "react";
import type { Socket } from "socket.io-client";
import type { Participante } from "../../lib/mediosSala";
import Button from "../ui/Button";

export type ModeracionSala = { espera: boolean; dibujo: boolean; pendientes: Participante[]; micros: string[] };
export type Herramienta = "Pomodoro" | "Recursos" | "Moderación";
type Reloj = { pomodoro: { fase: "estudio" | "descanso"; fin: number | null; restante: number } | null; ahora: number };
type Recurso = { id: string; titulo: string; url: string };

export default function HerramientasSala({ socket, herramienta, anfitrion, personas, uid, moderacion, onCerrar }: {
  socket: Socket; herramienta: Herramienta; anfitrion: boolean; personas: Participante[]; uid: string;
  moderacion: ModeracionSala; onCerrar: () => void;
}) {
  const [reloj, setReloj] = useState<Reloj["pomodoro"]>(null);
  const [desfase, setDesfase] = useState(0);
  const [ahora, setAhora] = useState(() => Date.now());
  const [recursos, setRecursos] = useState<Recurso[]>([]);
  const [titulo, setTitulo] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let vigente = true;
    const actualizar = (estado: Reloj) => {
      const local = Date.now();
      setAhora(local);
      setDesfase(estado.ahora - local);
      setReloj(estado.pomodoro);
    };
    socket.on("pomodoro:estado", actualizar);
    socket.on("recursos:estado", setRecursos);
    socket.timeout(6000).emit("herramientas:estado", (fallo: Error | null, estado?: Reloj & { recursos: Recurso[] }) => {
      if (!vigente) return;
      if (fallo || !estado) setError("No se pudieron sincronizar las herramientas.");
      else {
        actualizar(estado);
        setRecursos(estado.recursos);
      }
      setCargando(false);
    });
    const intervalo = herramienta === "Pomodoro" ? window.setInterval(() => setAhora(Date.now()), 250) : undefined;
    return () => {
      vigente = false;
      window.clearInterval(intervalo);
      socket.off("pomodoro:estado", actualizar);
      socket.off("recursos:estado", setRecursos);
    };
  }, [socket, herramienta]);

  const restante = reloj ? Math.max(0, Math.ceil((reloj.fin === null ? reloj.restante : reloj.fin - ahora - desfase) / 1000)) : 0;
  const tiempo = `${Math.floor(restante / 60)}:${String(restante % 60).padStart(2, "0")}`;

  function agregar(evento: FormEvent) {
    evento.preventDefault();
    if (enviando || !socket.connected) return;
    setEnviando(true);
    socket.timeout(6000).emit("recursos:agregar", { titulo, url }, (fallo: Error | null, resultado?: { error?: string }) => {
      setEnviando(false);
      setError(fallo ? "No se confirmó el envío." : resultado?.error ?? "");
      if (!fallo && !resultado?.error) {
        setTitulo("");
        setUrl("");
      }
    });
  }

  function moderar(accion: string, objetivo?: string) {
    if (socket.connected) socket.emit("moderacion:accion", { accion, uid: objetivo });
  }

  return (
    <div className="space-y-4 p-space-md">
      <div className="flex items-center justify-between gap-2">
        <h2 id="titulo-herramienta" className="font-headline text-lg font-semibold">{herramienta}</h2>
        <Button variante="secondary" icono="close" className="w-11! px-0!" onClick={onCerrar}><span className="sr-only">Cerrar</span></Button>
      </div>
      {cargando && <p role="status">Sincronizando…</p>}
      {error && <p role="status" className="text-error">{error}</p>}
      {herramienta === "Pomodoro" && <>
        <p role="status">{!reloj ? "Aún no ha empezado un bloque." : restante === 0 ? "Bloque terminado." :
          `${reloj.fase === "estudio" ? "Estudio" : "Descanso"}${reloj.fin === null ? " en pausa" : ""}`}</p>
        <p role="timer" className="text-4xl font-semibold tabular-nums">{tiempo}</p>
        {anfitrion && <div className="flex flex-wrap gap-2">
          <Button variante="secondary" onClick={() => socket.emit("pomodoro:accion", "estudio25")}>Estudio · 25 min</Button>
          <Button variante="secondary" onClick={() => socket.emit("pomodoro:accion", "estudio50")}>Estudio · 50 min</Button>
          <Button variante="secondary" onClick={() => socket.emit("pomodoro:accion", "descanso")}>Descanso · 5 min</Button>
          {restante > 0 && <>
            <Button variante="secondary" onClick={() => socket.emit("pomodoro:accion", reloj?.fin === null ? "reanudar" : "pausar")}>
              {reloj?.fin === null ? "Reanudar" : "Pausar"}
            </Button>
            <Button variante="secondary" onClick={() => socket.emit("pomodoro:accion", "extender")}>Añadir 5 min</Button>
          </>}
        </div>}
      </>}
      {herramienta === "Recursos" && <>
        <p className="text-sm text-on-surface-variant">Comparte enlaces a guías y materiales durante la sesión.</p>
        <form onSubmit={agregar} className="grid gap-2">
          <label>Título<input required maxLength={100} value={titulo} onChange={evento => setTitulo(evento.target.value)}
            className="block min-h-11 w-full rounded-lg border border-outline px-3" /></label>
          <label>Enlace HTTPS<input required type="url" maxLength={2048} value={url} onChange={evento => setUrl(evento.target.value)}
            className="block min-h-11 w-full rounded-lg border border-outline px-3" /></label>
          <Button type="submit" disabled={enviando}>Compartir enlace</Button>
        </form>
        {recursos.length > 0 && <ul className="space-y-2">
          {recursos.map(r => <li key={r.id}><a href={r.url} target="_blank" rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-primary underline wrap-anywhere">{r.titulo} <span className="sr-only">(abre en otra pestaña)</span></a></li>)}
        </ul>}
      </>}
      {herramienta === "Moderación" && anfitrion && <>
        <div className="flex flex-wrap gap-2">
          <Button variante="secondary" aria-pressed={moderacion.espera} onClick={() => moderar("espera")}>Sala de espera</Button>
          <Button variante="secondary" aria-pressed={!moderacion.dibujo} onClick={() => moderar("dibujo")}>Restringir dibujo</Button>
        </div>
        <h3 className="font-semibold">En espera</h3>
        {moderacion.pendientes.length === 0 ? <p>Nadie está esperando.</p> : <ul className="space-y-2">
          {[...new Map(moderacion.pendientes.map(p => [p.uid, p])).values()].map(p => <li key={p.uid} className="flex flex-wrap items-center gap-2">
            <span>{p.nombre}</span><Button variante="secondary" onClick={() => moderar("admitir", p.uid)}>Admitir</Button>
          </li>)}
        </ul>}
        <h3 className="font-semibold">Participantes en la sala</h3>
        <ul className="space-y-2">
          {personas.filter(p => p.uid !== uid).map(p => <li key={p.uid} className="flex flex-wrap items-center gap-2 rounded-lg border border-outline-variant p-2">
            <span>{p.nombre}</span>
            <Button variante="secondary" onClick={() => moderar("micro", p.uid)}>{moderacion.micros.includes(p.uid) ? "Permitir micrófono" : "Silenciar micrófono"}</Button>
            <Button variante="danger" onClick={() => moderar("expulsar", p.uid)}>Expulsar</Button>
          </li>)}
        </ul>
      </>}
    </div>
  );
}
