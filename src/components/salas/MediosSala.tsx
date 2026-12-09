import { useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { conectarMedios, type PersonaAV } from "../../lib/mediosSala";
import Button from "../ui/Button";

type Presencia = { uid: string; nombre: string };
type Pistas = { audio?: MediaStreamTrack; video?: MediaStreamTrack };

function Reproductor({ pista, video, alBloquear }: {
  pista: MediaStreamTrack; video?: boolean; alBloquear?: (bloqueado: boolean) => void;
}) {
  const ref = useRef<HTMLMediaElement>(null);
  useEffect(() => {
    const elemento = ref.current;
    if (!elemento) return;
    elemento.srcObject = new MediaStream([pista]);
    if (!video) void elemento.play().catch(error => {
      if (error instanceof DOMException && error.name === "NotAllowedError") alBloquear?.(true);
    });
    return () => { elemento.srcObject = null; };
  }, [pista, video, alBloquear]);
  return video
    ? <video ref={elemento => { ref.current = elemento; }} autoPlay muted playsInline className="absolute inset-0 h-full w-full object-contain" aria-hidden="true" />
    : <audio ref={elemento => { ref.current = elemento; }} autoPlay aria-hidden="true" />;
}

export default function MediosSala({ socket, personas, uid }: { socket: Socket; personas: Presencia[]; uid: string }) {
  const [lista, setLista] = useState<PersonaAV[]>([]);
  const [remotas, setRemotas] = useState<Record<string, Pistas>>({});
  const [locales, setLocales] = useState<{ audio?: MediaStreamTrack; video?: MediaStreamTrack; pantalla?: MediaStreamTrack }>({});
  const [listo, setListo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [silencio, setSilencio] = useState(false);
  const [audioBloqueado, setAudioBloqueado] = useState(false);
  const [aviso, setAviso] = useState("");
  const sesion = useRef<ReturnType<typeof conectarMedios> | null>(null);
  const cuadricula = useRef<HTMLDivElement>(null);
  const pistas = useRef<typeof locales>({});
  const soportaPantalla = typeof navigator.mediaDevices?.getDisplayMedia === "function";
  const soportaMedios = typeof navigator.mediaDevices?.getUserMedia === "function";

  useEffect(() => {
    if (typeof RTCPeerConnection === "undefined") return;
    const conexion = conectarMedios(socket, {
      lista: personasAV => {
        setLista(personasAV);
        const ids = new Set(personasAV.map(({ id }) => id));
        setRemotas(prev => Object.fromEntries(Object.entries(prev).filter(([id]) => ids.has(id))));
      },
      pista: (id, track) => setRemotas(prev => ({
        ...prev, [id]: { ...prev[id], [track.kind]: track },
      })),
      listo: () => setListo(true),
      error: setAviso,
    });
    sesion.current = conexion;
    return () => {
      sesion.current = null;
      conexion.cerrar();
      for (const pista of Object.values(pistas.current)) pista.stop();
      pistas.current = {};
    };
  }, [socket]);

  async function cambiar(tipo: "audio" | "video" | "pantalla") {
    const conexion = sesion.current;
    if (!conexion || ocupado) return;
    setOcupado(true);
    setAviso("");
    const actualizar = async (pista?: MediaStreamTrack) => {
      if (sesion.current !== conexion) { pista?.stop(); return; }
      const anterior = pistas.current[tipo];
      if (anterior) anterior.onended = null;
      anterior?.stop();
      if (pista) {
        pistas.current[tipo] = pista;
        pista.onended = () => { if (pistas.current[tipo] === pista) void actualizar(); };
      } else delete pistas.current[tipo];
      setLocales({ ...pistas.current });
      const entrada = tipo === "audio" ? "audio" : "video";
      await conexion.publicar(entrada, pistas.current[entrada === "audio" ? "audio" : "pantalla"]
        ?? (entrada === "video" ? pistas.current.video : undefined) ?? null);
      await conexion.estado({ [tipo === "audio" ? "mic" : tipo === "video" ? "cam" : "pantalla"]: Boolean(pista) });
    };
    try {
      if (pistas.current[tipo]) await actualizar();
      else {
        const stream = tipo === "pantalla"
          ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
          : await navigator.mediaDevices.getUserMedia({ [tipo]: true });
        const [pista] = stream.getTracks();
        if (!pista) return;
        if (tipo === "pantalla") {
          const permitido = await conexion.estado({ pantalla: true });
          if (!permitido || pista.readyState === "ended") {
            pista.stop();
            void conexion.estado({ pantalla: false });
            if (sesion.current === conexion) setAviso("No se inició la presentación. Solo puede presentar una persona a la vez.");
            return;
          }
        }
        await actualizar(pista);
      }
    } catch (error) {
      if (sesion.current !== conexion) return;
      const nombre = error instanceof DOMException ? error.name : "";
      setAviso(tipo === "pantalla"
        ? "No se inició la presentación. Puedes seleccionar una pantalla o ventana e intentarlo de nuevo."
        : nombre === "NotFoundError" ? "No encontramos el dispositivo. Conéctalo y vuelve a intentarlo. El chat sigue disponible."
          : "No se pudo activar el dispositivo. Revisa los permisos de cámara y micrófono en el navegador. El chat sigue disponible.");
    } finally {
      if (sesion.current === conexion) setOcupado(false);
    }
  }

  const presentador = lista.find(p => p.pantalla && p.id !== socket.id);
  const compatible = typeof RTCPeerConnection !== "undefined";
  const columnas = personas.length <= 1 ? "max-w-xl" : "sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3";
  return (
    <section aria-label="Videollamada" className="min-w-0">
      <div ref={cuadricula} className={`mx-auto grid gap-space-sm ${columnas}`}>
        {personas.map(persona => {
          const propio = persona.uid === uid;
          const sesiones = lista.filter(p => p.uid === persona.uid);
          const remoto = sesiones.find(p => p.pantalla) ?? sesiones.find(p => p.cam) ?? sesiones[0];
          const mic = propio ? Boolean(locales.audio) : sesiones.some(p => p.mic);
          const cam = propio ? Boolean(locales.video) : sesiones.some(p => p.cam);
          const pantalla = propio ? Boolean(locales.pantalla) : Boolean(remoto?.pantalla);
          const video = propio ? locales.pantalla ?? locales.video : remoto && remotas[remoto.id]?.video;
          const descripcion = `${persona.nombre}${propio ? " (tú)" : ""}, micrófono ${mic ? "encendido" : "apagado"}, cámara ${cam ? "encendida" : "apagada"}${pantalla ? ", compartiendo pantalla" : ""}`;
          return (
            <article key={persona.uid} aria-label={descripcion}
              className="relative flex aspect-video items-center justify-center overflow-hidden rounded-lg border border-outline-variant bg-surface-container">
              {video && (cam || pantalla)
                ? <Reproductor pista={video} video />
                : <span aria-hidden="true" className="rounded-full bg-primary-fixed p-4 font-headline text-xl text-on-primary-fixed">{persona.nombre.split(" ").slice(0, 2).map(p => p[0]).join("").toUpperCase()}</span>}
              {!propio && !silencio && sesiones.map(p => {
                const pista = remotas[p.id]?.audio;
                return pista && p.mic ? <Reproductor key={p.id} pista={pista} alBloquear={setAudioBloqueado} /> : null;
              })}
              <div className="absolute inset-x-2 bottom-2 flex flex-wrap items-center gap-2 rounded bg-surface-container-lowest p-1.5 text-sm text-on-surface">
                <span className="min-w-0 break-words">{persona.nombre}{propio ? " (tú)" : ""}</span>
                <span className="material-symbols-outlined" aria-hidden="true">{mic ? "mic" : "mic_off"}</span>
                <span className="material-symbols-outlined" aria-hidden="true">{cam ? "videocam" : "videocam_off"}</span>
                {pantalla && <span>Presentando</span>}
              </div>
            </article>
          );
        })}
      </div>
      <div role="group" aria-label="Controles de privacidad y presentación" className="mt-space-sm flex flex-wrap gap-space-xs">
        <Button variante="secondary" icono={locales.audio ? "mic" : "mic_off"} aria-pressed={Boolean(locales.audio)}
          disabled={!listo || !soportaMedios} aria-busy={ocupado} onClick={() => void cambiar("audio")}>Micrófono</Button>
        <Button variante="secondary" icono={locales.video ? "videocam" : "videocam_off"} aria-pressed={Boolean(locales.video)}
          disabled={!listo || !soportaMedios} aria-busy={ocupado} onClick={() => void cambiar("video")}>Cámara</Button>
        <Button variante="secondary" icono="screen_share" aria-pressed={Boolean(locales.pantalla)} aria-describedby="estado-presentacion"
          disabled={!listo || !soportaPantalla || Boolean(presentador && !locales.pantalla)}
          aria-busy={ocupado} onClick={() => void cambiar("pantalla")}>
          Compartir pantalla
        </Button>
        <Button variante="secondary" icono={silencio ? "volume_off" : "volume_up"} aria-pressed={silencio}
          onClick={() => setSilencio(valor => !valor)}>Silenciar audio de los demás</Button>
        {audioBloqueado && !silencio && (
          <Button variante="secondary" onClick={() => {
            const audios = [...(cuadricula.current?.querySelectorAll("audio") ?? [])];
            void Promise.all(audios.map(audio => audio.play())).then(() => setAudioBloqueado(false), () => setAudioBloqueado(true));
          }}>Reproducir audio recibido</Button>
        )}
      </div>
      {!soportaMedios && <p className="mt-2 text-sm">La cámara y el micrófono requieren un navegador compatible y una conexión HTTPS.</p>}
      <p id="estado-presentacion" role="status" className="mt-2 text-sm">
        {!soportaPantalla ? "Este navegador no permite compartir pantalla."
          : locales.pantalla ? "Estás compartiendo pantalla. Vuelve a pulsar el control para detener la presentación."
            : presentador ? `${presentador.nombre} está compartiendo pantalla.` : ""}
      </p>
      <p role="status" className="text-sm">{aviso || (!compatible ? "Este navegador no admite videollamadas. El chat sigue disponible."
        : !listo ? "Preparando audio y video…" : "")}</p>
    </section>
  );
}
