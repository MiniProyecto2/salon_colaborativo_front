import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Socket } from "socket.io-client";
import { conectarMedios, type Participante, type PersonaAV } from "../../lib/mediosSala";
import AvatarPerfil from "../perfil/AvatarPerfil";
import Button from "../ui/Button";

type Pistas = { audio?: MediaStreamTrack; video?: MediaStreamTrack };
const estiloControl = "aria-pressed:border-secondary aria-pressed:bg-secondary-fixed aria-pressed:text-on-secondary-fixed";

function Reproductor({ pista, video, presentacion, alBloquear }: {
  pista: MediaStreamTrack; video?: boolean; presentacion?: boolean; alBloquear?: (bloqueado: boolean) => void;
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
    ? <video ref={elemento => { ref.current = elemento; }} autoPlay muted playsInline
        className={`absolute inset-0 h-full w-full ${presentacion ? "object-contain" : "object-cover"}`} aria-hidden="true" />
    : <audio ref={elemento => { ref.current = elemento; }} autoPlay aria-hidden="true" />;
}

export default function MediosSala({ socket, personas, uid, fotoPropia, acciones }: {
  socket: Socket; personas: Participante[]; uid: string; fotoPropia?: string | null; acciones: ReactNode;
}) {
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
  const presentadorUid = locales.pantalla ? uid : presentador?.uid;
  const compatible = typeof RTCPeerConnection !== "undefined";
  const columnas = presentadorUid ? "grid-cols-2 md:grid-cols-3 xl:grid-cols-4" : personas.length <= 1 ? "grid-cols-1" : personas.length <= 4
    ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3";
  const orden = presentadorUid
    ? [...personas.filter(p => p.uid === presentadorUid), ...personas.filter(p => p.uid !== presentadorUid)]
    : personas;
  return (
    <>
      <section aria-label="Videollamada" className="flex min-w-0 flex-col gap-space-sm rounded-[12px] bg-inverse-surface p-space-sm text-inverse-on-surface lg:p-space-md">
        <div className="flex flex-wrap items-center justify-between gap-space-xs">
          <h2 className="inline-flex items-center gap-space-xs font-headline text-sm font-semibold">
            <span className="material-symbols-outlined text-media-acento" aria-hidden="true">{presentadorUid ? "present_to_all" : "group"}</span>
            {presentadorUid ? "Pantalla compartida" : "Videollamada"}
          </h2>
          <p className="rounded-full bg-media-fondo px-3 py-1 text-sm tabular-nums">
            {personas.length} {personas.length === 1 ? "participante" : "participantes"}
          </p>
        </div>
      <div ref={cuadricula} className={`grid flex-1 items-stretch gap-space-sm ${!presentadorUid && personas.length <= 2 ? "content-stretch" : "content-start"} ${columnas}`}>
        {orden.map(persona => {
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
              className={`relative flex min-w-0 items-center justify-center overflow-hidden rounded-[12px] border
                ${pantalla || (video && cam) ? "border-media-acento" : "border-[#5d5e66]"}
                ${pantalla ? "col-span-full aspect-video bg-media-fondo"
                  : presentadorUid ? "aspect-[4/3] bg-[#45464e] md:max-h-36"
                    : personas.length === 1 ? "min-h-64 bg-[#45464e]"
                      : personas.length === 2 ? "min-h-44 bg-[#45464e]" : "aspect-video min-h-36 bg-[#45464e]"}`}>
              {video && (cam || pantalla)
                ? <Reproductor pista={video} video presentacion={pantalla} />
                : <AvatarPerfil foto={propio && fotoPropia !== undefined ? fotoPropia : persona.photoURL}
                    nombre={persona.nombre} redondo
                    className={presentadorUid && !pantalla
                      ? "size-12 text-base! [&_.material-symbols-outlined]:text-2xl"
                      : "size-20 sm:size-24"} />}
              {!propio && !silencio && sesiones.map(p => {
                const pista = remotas[p.id]?.audio;
                return pista && p.mic ? <Reproductor key={p.id} pista={pista} alBloquear={setAudioBloqueado} /> : null;
              })}
              <div className="absolute inset-x-3 bottom-3 flex w-fit max-w-[calc(100%_-_1.5rem)] flex-wrap items-center gap-space-xs rounded-md bg-media-fondo px-3 py-2 text-sm text-inverse-on-surface">
                <span className="min-w-0 break-words">{persona.nombre}{propio ? " (tú)" : ""}</span>
                <span className="material-symbols-outlined" aria-hidden="true">{mic ? "mic" : "mic_off"}</span>
                <span className="material-symbols-outlined" aria-hidden="true">{cam ? "videocam" : "videocam_off"}</span>
                {pantalla && <span className="rounded-full bg-media-acento px-2 py-0.5 text-media-en-acento">Presentando</span>}
              </div>
            </article>
          );
        })}
      </div>
      {!soportaMedios && <p className="text-sm">La cámara y el micrófono requieren un navegador compatible y una conexión HTTPS.</p>}
      <p id="estado-presentacion" role="status" className="text-sm empty:sr-only">
        {!soportaPantalla ? "Este navegador no permite compartir pantalla."
          : locales.pantalla ? "Estás compartiendo pantalla. Vuelve a pulsar el control para detener la presentación."
            : presentador ? `${presentador.nombre} está compartiendo pantalla.` : ""}
      </p>
      <p role="status" className="text-sm empty:sr-only">{aviso || (!compatible ? "Este navegador no admite videollamadas. El chat sigue disponible."
        : !listo ? "Preparando audio y video…" : "")}</p>
      </section>
      <footer className="sticky bottom-0 z-20 col-span-full row-start-2 border-t border-outline-variant bg-surface-container-low p-space-xs">
        <div role="group" aria-label="Controles de la sala" className="grid grid-cols-5 gap-1.5 sm:flex sm:flex-wrap sm:justify-center sm:gap-space-sm [&>button]:min-w-0 [&>button]:gap-1 [&>button]:px-1 sm:[&>button]:w-auto sm:[&>button]:gap-2 sm:[&>button]:px-4 max-sm:[&>button]:flex-col">
        <Button variante="secondary" className={estiloControl} icono={locales.audio ? "mic" : "mic_off"} aria-pressed={Boolean(locales.audio)}
          aria-label="Micrófono" disabled={!listo || !soportaMedios} aria-busy={ocupado} onClick={() => void cambiar("audio")}>
          <span className="sm:hidden">Mic</span><span className="hidden sm:inline">Micrófono</span>
        </Button>
        <Button variante="secondary" className={estiloControl} icono={locales.video ? "videocam" : "videocam_off"} aria-pressed={Boolean(locales.video)}
          disabled={!listo || !soportaMedios} aria-busy={ocupado} onClick={() => void cambiar("video")}>Cámara</Button>
        <Button variante="secondary" className={estiloControl} icono="screen_share" aria-label="Compartir pantalla" aria-pressed={Boolean(locales.pantalla)} aria-describedby="estado-presentacion"
          disabled={!listo || !soportaPantalla || Boolean(presentador && !locales.pantalla)}
          aria-busy={ocupado} onClick={() => void cambiar("pantalla")}>
          <span className="sm:hidden">Pantalla</span><span className="hidden sm:inline">Compartir pantalla</span>
        </Button>
        <Button variante="secondary" className={estiloControl} icono={silencio ? "volume_off" : "volume_up"}
          aria-label="Audio de los demás: silenciar" aria-pressed={silencio}
          onClick={() => setSilencio(valor => !valor)}><span className="sm:hidden">Audio</span><span className="hidden sm:inline">Silenciar audio</span></Button>
        {acciones}
        {audioBloqueado && !silencio && (
          <Button variante="secondary" className="col-span-full" onClick={() => {
            const audios = [...(cuadricula.current?.querySelectorAll("audio") ?? [])];
            void Promise.all(audios.map(audio => audio.play())).then(() => setAudioBloqueado(false), () => setAudioBloqueado(true));
          }}>Reproducir audio recibido</Button>
        )}
        </div>
      </footer>
    </>
  );
}
