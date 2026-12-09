import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Socket } from "socket.io-client";
import { conectarMedios, type CanalMedios, type Participante, type PersonaAV } from "../../lib/mediosSala";
import AvatarPerfil from "../perfil/AvatarPerfil";
import Button from "../ui/Button";
import VideoSala from "./VideoSala";

type Pistas = Partial<Record<CanalMedios, MediaStreamTrack>>;
const estiloControl = "aria-pressed:border-secondary aria-pressed:bg-secondary-fixed aria-pressed:text-on-secondary-fixed";

function AudioSala({ pista, alBloquear }: {
  pista: MediaStreamTrack; alBloquear: (bloqueado: boolean) => void;
}) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const elemento = ref.current;
    if (!elemento) return;
    elemento.srcObject = new MediaStream([pista]);
    void elemento.play().catch(error => {
      if (error instanceof DOMException && error.name === "NotAllowedError") alBloquear(true);
    });
    return () => { elemento.srcObject = null; };
  }, [pista, alBloquear]);
  return <audio ref={ref} autoPlay aria-hidden="true" />;
}

export default function MediosSala({ socket, personas, uid, fotoPropia, acciones }: {
  socket: Socket; personas: Participante[]; uid: string; fotoPropia?: string | null; acciones: ReactNode;
}) {
  const [lista, setLista] = useState<PersonaAV[]>([]);
  const [remotas, setRemotas] = useState<Record<string, Pistas>>({});
  const [locales, setLocales] = useState<Pistas>({});
  const [listo, setListo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [silencio, setSilencio] = useState(false);
  const [reproduccionBloqueada, setReproduccionBloqueada] = useState(false);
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
      pista: (id, canal, track) => setRemotas(prev => ({
        ...prev, [id]: { ...prev[id], [canal]: track },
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
    const actual = sesion.current;
    if (!actual || ocupado) return;
    const conexion = actual;
    setOcupado(true);
    setAviso("");
    function reemplazar(canal: CanalMedios, pista?: MediaStreamTrack) {
      const anterior = pistas.current[canal];
      if (anterior) {
        anterior.onended = null;
        anterior.onmute = null;
        anterior.onunmute = null;
        anterior.stop();
      }
      if (pista) pistas.current[canal] = pista;
      else delete pistas.current[canal];
    }

    function publicar() {
      const activas = { ...pistas.current };
      setLocales(activas);
      return conexion.publicar(activas);
    }

    async function detenerPresentacion(mensaje = "") {
      if (sesion.current !== conexion) return;
      reemplazar("pantalla");
      reemplazar("audioPantalla");
      setAviso(mensaje);
      await publicar();
      await conexion.estado({ pantalla: false, audioPantalla: false });
    }

    async function actualizarDispositivo(canal: "audio" | "video", pista?: MediaStreamTrack) {
      if (sesion.current !== conexion) { pista?.stop(); return; }
      reemplazar(canal, pista);
      if (pista) pista.onended = () => {
        if (pistas.current[canal] === pista) void actualizarDispositivo(canal);
      };
      await publicar();
      await conexion.estado({ [canal === "audio" ? "mic" : "cam"]: Boolean(pista) });
    }

    try {
      if (tipo !== "pantalla") {
        if (pistas.current[tipo]) await actualizarDispositivo(tipo);
        else {
          const stream = await navigator.mediaDevices.getUserMedia({ [tipo]: true });
          await actualizarDispositivo(tipo, stream.getTracks()[0]);
        }
      } else if (pistas.current.pantalla) {
        await detenerPresentacion();
      } else {
        const opciones: DisplayMediaStreamOptions & { windowAudio: "window"; selfBrowserSurface: "exclude" } = {
          video: { width: { ideal: 1280, max: 1920 }, height: { ideal: 720, max: 1080 }, frameRate: { ideal: 20, max: 30 } },
          audio: true,
          windowAudio: "window",
          selfBrowserSurface: "exclude",
        };
        const stream = await navigator.mediaDevices.getDisplayMedia(opciones);
        const [video] = stream.getVideoTracks();
        const audio = stream.getAudioTracks().find(pista => pista.readyState === "live");
        if (!video || sesion.current !== conexion) {
          stream.getTracks().forEach(pista => pista.stop());
          return;
        }
        const aceptado = await conexion.estado({ pantalla: true, audioPantalla: Boolean(audio) });
        if (!aceptado || video.readyState === "ended" || sesion.current !== conexion) {
          stream.getTracks().forEach(pista => pista.stop());
          if (sesion.current === conexion) {
            void conexion.estado({ pantalla: false, audioPantalla: false });
            setAviso("No se inició la presentación. Revisa la conexión a la sala y vuelve a intentarlo.");
          }
          return;
        }
        reemplazar("pantalla", video);
        reemplazar("audioPantalla", audio);
        const avisoSinAudio = "Compartes solo video. Elige una pestaña o ventana compatible y activa la opción de compartir audio en el navegador.";
        video.onmute = () => {
          if (pistas.current.pantalla === video) {
            setAviso("El navegador pausó la captura. Vuelve a la pestaña de la sala o a la ventana compartida para continuar.");
          }
        };
        video.onunmute = () => {
          if (pistas.current.pantalla === video) setAviso(pistas.current.audioPantalla ? "" : avisoSinAudio);
        };
        video.onended = () => {
          if (pistas.current.pantalla === video) {
            void detenerPresentacion("El navegador terminó la captura. Vuelve a pulsar Compartir pantalla para iniciarla de nuevo.");
          }
        };
        if (audio) {
          audio.onended = () => {
            if (sesion.current !== conexion || pistas.current.audioPantalla !== audio) return;
            reemplazar("audioPantalla");
            void publicar();
            void conexion.estado({ audioPantalla: false });
            setAviso("La pantalla sigue compartida sin audio.");
          };
        } else setAviso(avisoSinAudio);
        await publicar();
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

  const presentaciones = lista
    .filter(p => p.pantalla && p.id !== socket.id)
    .map(p => ({
      id: p.id, nombre: p.nombre,
      video: p.mediosSeparados ? remotas[p.id]?.pantalla : remotas[p.id]?.video,
      audio: p.audioPantalla ? remotas[p.id]?.audioPantalla : undefined,
    }));
  if (locales.pantalla) {
    presentaciones.unshift({ id: "local", nombre: "Tu pantalla", video: locales.pantalla, audio: undefined });
  }
  const hayPresentacion = presentaciones.length > 0;
  const compatible = typeof RTCPeerConnection !== "undefined";
  const columnas = hayPresentacion ? "grid-cols-2 md:grid-cols-3 xl:grid-cols-4" : personas.length <= 1 ? "grid-cols-1" : personas.length <= 4
    ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3";
  return (
    <>
      <section aria-label="Videollamada" className="flex min-w-0 flex-col gap-space-sm rounded-[12px] bg-inverse-surface p-space-sm text-inverse-on-surface lg:p-space-md">
        <div className="flex flex-wrap items-center justify-between gap-space-xs">
          <h2 className="inline-flex items-center gap-space-xs font-headline text-sm font-semibold">
            <span className="material-symbols-outlined text-media-acento" aria-hidden="true">{hayPresentacion ? "present_to_all" : "group"}</span>
            {hayPresentacion ? "Pantalla compartida" : "Videollamada"}
          </h2>
          <p className="rounded-full bg-media-fondo px-3 py-1 text-sm tabular-nums">
            {personas.length} {personas.length === 1 ? "participante" : "participantes"}
          </p>
        </div>
      <div ref={cuadricula} className="flex min-h-0 flex-1 flex-col">
        {hayPresentacion && (
          <div className={`mb-space-sm grid gap-space-sm ${presentaciones.length > 1 ? "xl:grid-cols-2" : ""}`}>
            {presentaciones.map(p => (
              <article key={p.id} aria-label={`Pantalla compartida: ${p.nombre}`}
                className="relative grid w-full min-w-0 aspect-video place-items-center overflow-hidden rounded-[12px] border border-media-acento bg-media-fondo lg:max-h-[max(16rem,calc(100dvh_-_14rem))]">
                {p.video ? <VideoSala key={p.video.id} pista={p.video} audio={p.audio} presentacion silencio={silencio} />
                  : <p role="status" className="p-space-sm text-center text-sm">Recibiendo pantalla de {p.nombre}…</p>}
                <span className="absolute bottom-2 left-2 max-w-[calc(100%_-_1rem)] rounded-md bg-media-fondo px-2 py-1 text-sm wrap-anywhere">{p.nombre}</span>
              </article>
            ))}
          </div>
        )}
      <div className={`grid items-stretch gap-space-sm ${hayPresentacion ? "content-start" : "flex-1"} ${!hayPresentacion && personas.length <= 2 ? "content-stretch" : "content-start"} ${columnas}`}>
        {personas.map(persona => {
          const propio = persona.uid === uid;
          const sesiones = lista.filter(p => p.uid === persona.uid);
          const remoto = sesiones.find(p => p.cam && (p.mediosSeparados || !p.pantalla));
          const mic = propio ? Boolean(locales.audio) : sesiones.some(p => p.mic);
          const cam = propio ? Boolean(locales.video) : sesiones.some(p => p.cam);
          const pantalla = propio ? Boolean(locales.pantalla) : sesiones.some(p => p.pantalla);
          const video = propio ? locales.video : remoto && remotas[remoto.id]?.video;
          const descripcion = `${persona.nombre}${propio ? " (tú)" : ""}, micrófono ${mic ? "encendido" : "apagado"}, cámara ${cam ? "encendida" : "apagada"}${pantalla ? ", compartiendo pantalla" : ""}`;
          return (
            <article key={persona.uid} aria-label={descripcion}
              className={`relative flex w-full min-w-0 items-center justify-center overflow-hidden rounded-[12px] border
                ${pantalla || (video && cam) ? "border-media-acento" : "border-[#5d5e66]"}
                ${hayPresentacion ? "h-32 bg-[#45464e] sm:h-36"
                    : personas.length === 1 ? "min-h-64 bg-[#45464e]"
                      : personas.length === 2 ? "min-h-44 bg-[#45464e]" : "aspect-video min-h-36 bg-[#45464e]"}`}>
              {video && cam
                ? <VideoSala key={video.id} pista={video} />
                : cam && (propio || remoto) ? <p role="status" className="px-2 text-center text-sm">Esperando cámara…</p>
                : <AvatarPerfil foto={propio && fotoPropia !== undefined ? fotoPropia : persona.photoURL}
                    nombre={persona.nombre} redondo
                    className={hayPresentacion
                      ? "size-12 text-base! [&_.material-symbols-outlined]:text-2xl"
                      : "size-20 sm:size-24"} />}
              {!propio && !silencio && sesiones.map(p => {
                const pista = remotas[p.id]?.audio;
                return pista && p.mic ? <AudioSala key={p.id} pista={pista} alBloquear={setReproduccionBloqueada} /> : null;
              })}
              <div className={`pointer-events-none absolute inset-x-2 bottom-2 flex flex-wrap items-center gap-1 rounded-md bg-media-fondo px-2 py-1 text-sm text-inverse-on-surface ${hayPresentacion ? "" : "right-auto max-w-[calc(100%_-_1rem)]"}`}>
                <span className={hayPresentacion ? "w-full truncate" : "min-w-0 break-words"} title={persona.nombre}>{persona.nombre}{propio ? " (tú)" : ""}</span>
                <span className="material-symbols-outlined" aria-hidden="true">{mic ? "mic" : "mic_off"}</span>
                <span className="material-symbols-outlined" aria-hidden="true">{cam ? "videocam" : "videocam_off"}</span>
                {pantalla && <span className="rounded-full bg-media-acento px-2 py-0.5 text-media-en-acento">{hayPresentacion ? "Pantalla" : "Presentando"}</span>}
              </div>
            </article>
          );
        })}
      </div>
      </div>
      {!soportaMedios && <p className="text-sm">La cámara y el micrófono requieren un navegador compatible y una conexión HTTPS.</p>}
      <p id="estado-presentacion" role="status" className="text-sm empty:sr-only">
        {locales.pantalla ? "Estás compartiendo pantalla. Vuelve a pulsar Pantalla para detener la presentación."
          : !soportaPantalla ? "Puedes ver lo que comparten los demás. Este navegador no permite iniciar una presentación."
            : ""}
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
          disabled={!listo || !soportaPantalla}
          aria-busy={ocupado} onClick={() => void cambiar("pantalla")}>
          <span className="sm:hidden">Pantalla</span><span className="hidden sm:inline">Compartir pantalla</span>
        </Button>
        <Button variante="secondary" className={estiloControl} icono={silencio ? "volume_off" : "volume_up"}
          aria-label="Audio de los demás: silenciar" aria-pressed={silencio}
          onClick={() => setSilencio(valor => !valor)}><span className="sm:hidden">Audio</span><span className="hidden sm:inline">Silenciar audio</span></Button>
        {acciones}
        {reproduccionBloqueada && (
          <Button variante="secondary" className="col-span-full" onClick={() => {
            const reproductores = [...(cuadricula.current?.querySelectorAll<HTMLMediaElement>("audio, video") ?? [])];
            void Promise.all(reproductores.map(reproductor => reproductor.play())).then(
              () => setReproduccionBloqueada(false), () => setReproduccionBloqueada(true));
          }}>Reproducir audio y video</Button>
        )}
        </div>
      </footer>
    </>
  );
}
