import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Socket } from "socket.io-client";
import Button from "../ui/Button";

type Punto = [number, number];
type Segmento = [number, number, number, number];
type Puntero = { id: string; nombre: string; x: number; y: number };
type Pdf = { nombre: string; archivo: ArrayBuffer };

function ruta([x1, y1, x2, y2]: Segmento) {
  return `M${x1} ${y1}L${x2 === x1 && y2 === y1 ? x2 + 0.01 : x2} ${y2}`;
}

export default function PizarraSala({ socket, permitirDibujo, onCerrar }: { socket: Socket; permitirDibujo: boolean; onCerrar: () => void }) {
  const [dibujo, setDibujo] = useState("");
  const [estado, setEstado] = useState<"cargando" | "lista" | "llena" | "error">("cargando");
  const [intento, setIntento] = useState(0);
  const [origen, setOrigen] = useState<Punto>([0, 0]);
  const [punteros, setPunteros] = useState<Record<string, Puntero>>({});
  const [pdf, setPdf] = useState<{ nombre: string; url: string } | null>(null);
  const [errorPdf, setErrorPdf] = useState("");
  const trazo = useRef<{ id: number; punto: Punto; enviado: number } | null>(null);

  useEffect(() => {
    let vigente = true;
    let urlPdf: string | undefined;
    const caducidades = new Map<string, number>();
    const recibir = (segmento: Segmento) => setDibujo(anterior => anterior + ruta(segmento));
    const llenar = () => setEstado("llena");
    const recibirPdf = (archivo: Pdf | null) => {
      if (urlPdf) URL.revokeObjectURL(urlPdf);
      urlPdf = archivo ? URL.createObjectURL(new Blob([archivo.archivo], { type: "application/pdf" })) : undefined;
      setPdf(archivo && urlPdf ? { nombre: archivo.nombre, url: urlPdf } : null);
    };
    const actualizarPuntero = (puntero: Puntero) => {
      setPunteros(previos => ({ ...previos, [puntero.id]: puntero }));
      window.clearTimeout(caducidades.get(puntero.id));
      caducidades.set(puntero.id, window.setTimeout(() => {
        caducidades.delete(puntero.id);
        setPunteros(previos => Object.fromEntries(Object.entries(previos).filter(([id]) => id !== puntero.id)));
      }, 1600));
    };
    socket.on("pizarra:segmento", recibir);
    socket.on("pizarra:llena", llenar);
    socket.on("pizarra:puntero", actualizarPuntero);
    socket.on("pizarra:pdf", recibirPdf);
    socket.timeout(6000).emit("pizarra:pdf", (error: Error | null, datos?: { pdf: Pdf | null }) => {
      if (vigente && !error && datos) recibirPdf(datos.pdf);
    });
    socket.timeout(6000).emit("pizarra:estado",
      (error: Error | null, datos?: { segmentos: Segmento[]; llena: boolean }) => {
        if (!vigente) return;
        if (error || !datos) {
          setEstado("error");
          return;
        }
        setDibujo(datos.segmentos.map(ruta).join(""));
        setEstado(datos.llena ? "llena" : "lista");
      });
    return () => {
      vigente = false;
      socket.off("pizarra:segmento", recibir);
      socket.off("pizarra:llena", llenar);
      socket.off("pizarra:puntero", actualizarPuntero);
      socket.off("pizarra:pdf", recibirPdf);
      for (const timer of caducidades.values()) window.clearTimeout(timer);
      if (urlPdf) URL.revokeObjectURL(urlPdf);
    };
  }, [socket, intento]);

  function punto(evento: PointerEvent<SVGSVGElement>): Punto {
    const { left, top, width, height } = evento.currentTarget.getBoundingClientRect();
    return [
      origen[0] + Math.round(Math.min(1, Math.max(0, (evento.clientX - left) / width)) * 1000),
      origen[1] + Math.round(Math.min(1, Math.max(0, (evento.clientY - top) / height)) * 600),
    ];
  }

  function desplazar(x: number, y: number) {
    if (trazo.current) return;
    setOrigen(([anteriorX, anteriorY]) => [
      Math.max(-999_000, Math.min(999_000, anteriorX + x)),
      Math.max(-999_000, Math.min(999_000, anteriorY + y)),
    ]);
  }

  async function importar(archivo: File | undefined) {
    if (!archivo || !permitirDibujo || !socket.connected) return;
    if (archivo.size > 750_000) { setErrorPdf("El PDF debe pesar hasta 750 kB."); return; }
    try {
      const datos = await archivo.arrayBuffer();
      if (!socket.connected) return;
      socket.timeout(10000).emit("pizarra:importar", { nombre: archivo.name, archivo: datos },
        (error: Error | null, respuesta?: { error?: string }) => setErrorPdf(error ? "No se pudo compartir el PDF." : respuesta?.error ?? ""));
    } catch {
      setErrorPdf("No se pudo abrir el archivo.");
    }
  }

  function dibujar(evento: PointerEvent<SVGSVGElement>, terminar = false) {
    const actual = trazo.current;
    if (!actual || actual.id !== evento.pointerId || estado !== "lista" || !permitirDibujo) return;
    if (!terminar && evento.timeStamp - actual.enviado < 25) return;
    const siguiente = punto(evento);
    if (socket.connected && (actual.punto[0] !== siguiente[0] || actual.punto[1] !== siguiente[1])) {
      socket.emit("pizarra:segmento", [...actual.punto, ...siguiente]);
    }
    trazo.current = terminar ? null : { id: actual.id, punto: siguiente, enviado: evento.timeStamp };
  }

  return (
    <div className="space-y-3 p-space-md">
      <div className="flex items-center justify-between gap-2">
        <h2 id="titulo-pizarra" className="font-headline text-lg font-semibold">Pizarra compartida</h2>
        <Button variante="secondary" icono="close" className="w-11! px-0!" onClick={onCerrar}>
          <span className="sr-only">Cerrar pizarra</span>
        </Button>
      </div>
      <p role="status" className="text-sm text-on-surface-variant">
        {estado === "cargando" ? "Cargando la pizarra…" : estado === "error" ? "No se pudo sincronizar la pizarra."
          : estado === "llena" ? "La pizarra alcanzó su capacidad. Puedes seguir viendo los trazos."
            : !permitirDibujo ? "El anfitrión restringió el dibujo." : "Dibuja con el cursor, el dedo o un lápiz. Los participantes de esta sala verán tus trazos."}
      </p>
      {estado === "error" && <Button variante="secondary" onClick={() => {
        setEstado("cargando");
        setIntento(valor => valor + 1);
      }}>Reintentar</Button>}
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Desplazar la pizarra">
        {([{ icono: "arrow_back", texto: "Izquierda", x: -500, y: 0 },
          { icono: "arrow_forward", texto: "Derecha", x: 500, y: 0 },
          { icono: "arrow_upward", texto: "Arriba", x: 0, y: -300 },
          { icono: "arrow_downward", texto: "Abajo", x: 0, y: 300 }]).map(({ icono, texto, x, y }) =>
          <Button key={texto} variante="secondary" icono={icono} className="w-11! px-0!" onClick={() => desplazar(x, y)}>
            <span className="sr-only">{texto}</span>
          </Button>)}
        <Button variante="secondary" className="w-auto" onClick={() => {
          if (!trazo.current) setOrigen([0, 0]);
        }}>Centrar</Button>
      </div>
      {permitirDibujo && <label className="block text-sm">
        Importar PDF de referencia (hasta 750 kB)
        <input type="file" accept="application/pdf,.pdf" className="mt-1 block w-full text-sm"
          onChange={evento => {
            void importar(evento.currentTarget.files?.[0]);
            evento.currentTarget.value = "";
          }} />
      </label>}
      {errorPdf && <p role="status" className="text-error">{errorPdf}</p>}
      {pdf && <a className="inline-flex min-h-11 items-center text-primary underline wrap-anywhere"
        href={pdf.url} target="_blank" rel="noopener noreferrer">{pdf.nombre} <span className="sr-only">(abre en otra pestaña)</span></a>}
      <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface">
        <svg viewBox={`${origen[0]} ${origen[1]} 1000 600`} role="img" aria-label="Trazos de la pizarra de esta sala"
          className="block aspect-[5/3] w-full touch-none text-on-surface"
          onPointerDown={evento => {
            if (estado !== "lista" || !permitirDibujo || !socket.connected || trazo.current || evento.button !== 0) return;
            evento.currentTarget.setPointerCapture(evento.pointerId);
            const inicio = punto(evento);
            trazo.current = { id: evento.pointerId, punto: inicio, enviado: evento.timeStamp };
            socket.emit("pizarra:segmento", [...inicio, ...inicio]);
          }}
          onPointerMove={evento => dibujar(evento)}
          onPointerUp={evento => dibujar(evento, true)}
          onLostPointerCapture={evento => {
            if (trazo.current?.id === evento.pointerId) trazo.current = null;
          }}>
          <path d={dibujo} fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          {Object.values(punteros).map(p => <g key={p.id} className="fill-primary" aria-hidden="true">
            <circle cx={p.x} cy={p.y} r={6} />
            <text x={p.x + 10} y={p.y - 10} fontSize="19">{p.nombre}</text>
          </g>)}
        </svg>
      </div>
    </div>
  );
}
