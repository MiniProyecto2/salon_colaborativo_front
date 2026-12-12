import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Socket } from "socket.io-client";
import { conectarMedios, type CanalMedios, type Participante, type PersonaAV } from "../../lib/mediosSala";
import AvatarPerfil from "../perfil/AvatarPerfil";
import Icon from "../Icon";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import VideoSala from "./VideoSala";

type Pistas = Partial<Record<CanalMedios, MediaStreamTrack>>;
const estiloControl = "aria-pressed:border-secondary aria-pressed:bg-secondary-fixed aria-pressed:text-on-secondary-fixed";
const estiloSilencio = "w-11! min-h-11! px-0! shadow-sm aria-pressed:border-error aria-pressed:bg-error-container aria-pressed:text-on-error-container";
const tiposDispositivo = ["audio", "video"] as const;
type TipoDispositivo = (typeof tiposDispositivo)[number];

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

export default function MediosSala({ socket, personas, uid, fotoPropia, acciones, microBloqueado = false }: {
  socket: Socket; personas: Participante[]; uid: string; fotoPropia?: string | null; acciones: ReactNode; microBloqueado?: boolean;
}) {
  const [lista, setLista] = useState<PersonaAV[]>([]);
  const [remotas, setRemotas] = useState<Record<string, Pistas>>({});
  const [locales, setLocales] = useState<Pistas>({});
  const [listo, setListo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const operacionEnCurso = useRef(false);
  const [silenciados, setSilenciados] = useState<string[]>([]);
  const [pantallasSilenciadas, setPantallasSilenciadas] = useState<string[]>([]);
  const [panel, setPanel] = useState<"participantes" | TipoDispositivo | null>(null);
  const dispositivoAbierto = panel === "audio" || panel === "video" ? panel : null;
  const [dispositivos, setDispositivos] = useState<MediaDeviceInfo[]>([]);
  const [seleccion, setSeleccion] = useState<Record<TipoDispositivo, string>>({ audio: "", video: "" });
  const [reproduccionBloqueada, setReproduccionBloqueada] = useState(false);
  const [aviso, setAviso] = useState("");
  const sesion = useRef<ReturnType<typeof conectarMedios> | null>(null);
  const cuadricula = useRef<HTMLDivElement>(null);
  const pistas = useRef<typeof locales>({});
  const bloqueoMicro = useRef(microBloqueado);
  const soportaPantalla = typeof navigator.mediaDevices?.getDisplayMedia === "function";
  const soportaMedios = typeof navigator.mediaDevices?.getUserMedia === "function";
  const nombreDispositivo = dispositivoAbierto === "audio" ? "Micrófono" : "Cámara";
  const opcionesDispositivo = dispositivos.filter(d => d.kind === (dispositivoAbierto === "audio" ? "audioinput" : "videoinput") && d.deviceId && d.deviceId !== "default");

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

  useEffect(() => {
    function moderar({ micros }: { micros: string[] }) {
      bloqueoMicro.current = micros.includes(uid);
      const pista = pistas.current.audio;
      if (!bloqueoMicro.current || !pista) return;
      pista.onended = null;
      pista.stop();
      delete pistas.current.audio;
      const local = { ...pistas.current };
      setLocales(local);
      setAviso("El anfitrión silenció tu micrófono.");
      void sesion.current?.publicar(local);
    }
    socket.on("moderacion:estado", moderar);
    return () => { socket.off("moderacion:estado", moderar); };
  }, [socket, uid]);

  useEffect(() => {
    if (!dispositivoAbierto || !navigator.mediaDevices?.enumerateDevices) return;
    const medios = navigator.mediaDevices;
    let activo = true;
    const actualizar = () => {
      void medios.enumerateDevices().then(
        lista => { if (activo) setDispositivos(lista); },
        () => { if (activo) setDispositivos([]); },
      );
    };
    actualizar();
    medios.addEventListener("devicechange", actualizar);
    return () => {
      activo = false;
      medios.removeEventListener("devicechange", actualizar);
    };
  }, [dispositivoAbierto, locales.audio, locales.video]);

  async function cambiar(tipo: TipoDispositivo | "pantalla", nuevoDispositivo?: string) {
    const actual = sesion.current;
    if (!actual || operacionEnCurso.current || (tipo === "audio" && bloqueoMicro.current)) return;
    if (tipo !== "pantalla" && nuevoDispositivo !== undefined && !pistas.current[tipo]) {
      setSeleccion(prev => ({ ...prev, [tipo]: nuevoDispositivo }));
      setAviso("");
      return;
    }
    const conexion = actual;
    operacionEnCurso.current = true;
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
      if (sesion.current !== conexion || (canal === "audio" && bloqueoMicro.current)) { pista?.stop(); return; }
      reemplazar(canal, pista);
      if (pista) pista.onended = () => {
        if (pistas.current[canal] === pista) void actualizarDispositivo(canal);
      };
      await publicar();
      await conexion.estado({ [canal === "audio" ? "mic" : "cam"]: Boolean(pista) });
    }

    try {
      if (tipo !== "pantalla") {
        if (pistas.current[tipo] && nuevoDispositivo === undefined) await actualizarDispositivo(tipo);
        else {
          const id = nuevoDispositivo ?? seleccion[tipo];
          const stream = await navigator.mediaDevices.getUserMedia({ [tipo]: id ? { deviceId: { exact: id } } : true });
          const [pista] = stream.getTracks();
          if (!pista) throw new DOMException("Dispositivo no disponible", "NotFoundError");
          await actualizarDispositivo(tipo, pista);
          if (sesion.current === conexion && nuevoDispositivo !== undefined) {
            setSeleccion(prev => ({ ...prev, [tipo]: nuevoDispositivo }));
          }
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
        : nombre === "NotFoundError" || nombre === "OverconstrainedError" ? "No encontramos el dispositivo. Conéctalo o elige otro con la flecha junto al micrófono o la cámara. El chat sigue disponible."
          : "No se pudo activar el dispositivo. Revisa los permisos de cámara y micrófono en el navegador. El chat sigue disponible.");
    } finally {
      operacionEnCurso.current = false;
      if (sesion.current === conexion) setOcupado(false);
    }
  }

  function alternarSilencio(uid: string) {
    setSilenciados(prev => prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]);
  }

  const presentaciones = lista
    .filter(p => p.pantalla && p.id !== socket.id)
    .map(p => ({
      id: p.id, nombre: p.nombre, tieneAudio: Boolean(p.audioPantalla),
      video: p.mediosSeparados ? remotas[p.id]?.pantalla : remotas[p.id]?.video,
      audio: p.audioPantalla ? remotas[p.id]?.audioPantalla : undefined,
    }));
  if (locales.pantalla) {
    presentaciones.unshift({ id: "local", nombre: "Tu pantalla", tieneAudio: false, video: locales.pantalla, audio: undefined });
  }
  const hayPresentacion = presentaciones.length > 0;
  const compatible = typeof RTCPeerConnection !== "undefined";
  const columnas = hayPresentacion ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4" : personas.length <= 1 ? "grid-cols-1" : personas.length <= 4
    ? "grid-cols-2" : "grid-cols-2 xl:grid-cols-3";
  const integrantes = personas.map(persona => {
    const propio = persona.uid === uid;
    const sesiones = lista.filter(p => p.uid === persona.uid);
    return {
      ...persona, propio, sesiones,
      mic: propio ? Boolean(locales.audio) : sesiones.some(p => p.mic),
      cam: propio ? Boolean(locales.video) : sesiones.some(p => p.cam),
      pantalla: propio ? Boolean(locales.pantalla) : sesiones.some(p => p.pantalla),
    };
  });
  return (
    <>
      <section aria-label="Videollamada" className="flex min-w-0 flex-col gap-space-sm">
      <div ref={cuadricula} className="flex min-h-0 flex-1 flex-col">
        {hayPresentacion && (
          <div className={`mb-space-sm grid gap-space-sm ${presentaciones.length > 1 ? "xl:grid-cols-2" : ""}`}>
            {presentaciones.map(p => (
              <article key={p.id} aria-label={`Pantalla compartida: ${p.nombre}`}
                className="relative grid aspect-video w-full min-w-0 place-items-center overflow-hidden rounded-xl border border-outline-variant bg-media-fondo text-inverse-on-surface shadow-sm lg:max-h-[max(16rem,calc(100dvh_-_14rem))]">
                {p.video ? <VideoSala key={p.video.id} pista={p.video} audio={p.audio} presentacion silencio={pantallasSilenciadas.includes(p.id)} />
                  : <p role="status" className="p-space-sm text-center text-sm">Recibiendo pantalla de {p.nombre}…</p>}
                {p.tieneAudio && <Button variante="secondary" className={`absolute right-3 top-3 ${estiloSilencio}`}
                  icono={pantallasSilenciadas.includes(p.id) ? "volume_off" : "volume_up"}
                  aria-label={`Silenciar el audio de la pantalla de ${p.nombre}`}
                  aria-pressed={pantallasSilenciadas.includes(p.id)}
                  onClick={() => setPantallasSilenciadas(prev => prev.includes(p.id) ? prev.filter(id => id !== p.id) : [...prev, p.id])}>
                  <span className="sr-only">Audio de pantalla</span>
                </Button>}
                <span className="absolute bottom-2 left-2 inline-flex max-w-[calc(100%_-_1rem)] items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest/95 px-2.5 py-1 text-xs font-semibold text-on-surface shadow-sm backdrop-blur-sm wrap-anywhere">
                  <Icon name="present_to_all" className="text-[16px]! text-secondary" />{p.nombre}
                </span>
              </article>
            ))}
          </div>
        )}
      <div className={`grid items-stretch gap-space-sm ${hayPresentacion ? "content-start" : "flex-1"} ${!hayPresentacion && personas.length <= 2 ? "content-stretch" : "content-start"} ${columnas}`}>
        {integrantes.map(persona => {
          const { propio, sesiones, mic, cam, pantalla } = persona;
          const remoto = sesiones.find(p => p.cam && (p.mediosSeparados || !p.pantalla));
          const video = propio ? locales.video : remoto && remotas[remoto.id]?.video;
          const descripcion = `${persona.nombre}${propio ? " (tú)" : ""}, micrófono ${mic ? "encendido" : "apagado"}, cámara ${cam ? "encendida" : "apagada"}${pantalla ? ", compartiendo pantalla" : ""}`;
          return (
            <article key={persona.uid} aria-label={descripcion}
              className={`relative flex w-full min-w-0 items-center justify-center overflow-hidden rounded-xl border bg-surface-container-high shadow-sm
                ${pantalla ? "border-secondary" : "border-outline-variant"}
                ${hayPresentacion ? "aspect-video min-h-28"
                    : personas.length === 1 ? "min-h-64" : "aspect-[3/4] min-h-32 sm:aspect-video"}`}>
              {video && cam
                ? <VideoSala key={video.id} pista={video} />
                : cam && (propio || remoto) ? <p role="status" className="px-2 text-center text-sm">Esperando cámara…</p>
                : <AvatarPerfil foto={propio && fotoPropia !== undefined ? fotoPropia : persona.photoURL}
                    nombre={persona.nombre} redondo
                    className={hayPresentacion
                      ? "size-12 text-base! [&_.material-symbols-outlined]:text-2xl"
                      : "size-14 sm:size-24"} />}
              {!propio && !silenciados.includes(persona.uid) && sesiones.map(p => {
                const pista = remotas[p.id]?.audio;
                return pista && p.mic ? <AudioSala key={p.id} pista={pista} alBloquear={setReproduccionBloqueada} /> : null;
              })}
              {!propio && <Button variante="secondary" className={`absolute right-2 top-2 ${estiloSilencio}`}
                icono={silenciados.includes(persona.uid) ? "volume_off" : "volume_up"}
                aria-label={`Silenciar el micrófono de ${persona.nombre}`} aria-pressed={silenciados.includes(persona.uid)}
                onClick={() => alternarSilencio(persona.uid)}><span className="sr-only">Audio del integrante</span></Button>}
              <div className="pointer-events-none absolute bottom-2 left-2 flex max-w-[calc(100%_-_1rem)] flex-wrap items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest/95 px-2.5 py-1 text-xs font-semibold text-on-surface shadow-sm backdrop-blur-sm">
                <span className="min-w-0 truncate" title={persona.nombre}>{persona.nombre}{propio ? " (tú)" : ""}</span>
                <Icon name={mic ? "mic" : "mic_off"} className={`text-[16px]! ${mic ? "text-secondary" : "text-error"}`} />
                <Icon name={cam ? "videocam" : "videocam_off"} className={`text-[16px]! ${cam ? "text-secondary" : "text-error"}`} />
                {pantalla && <Icon name="present_to_all" className="text-[16px]! text-primary" />}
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
      <footer className="sticky bottom-0 z-20 col-span-full row-start-2 border-t border-outline-variant bg-surface-container-lowest/95 p-space-xs shadow-lg backdrop-blur-sm sm:rounded-xl sm:border">
        <div role="group" aria-label="Controles de la sala" className="flex flex-wrap items-center justify-center gap-1 sm:gap-space-sm">
        {tiposDispositivo.map(tipo => {
          const audio = tipo === "audio";
          const nombre = audio ? "Micrófono" : "Cámara";
          const activo = Boolean(locales[tipo]);
          const icono = audio ? (activo ? "mic" : "mic_off") : (activo ? "videocam" : "videocam_off");
          const estadoMedio = activo
            ? "border-secondary! bg-secondary! text-on-secondary! hover:opacity-90"
            : "border-error! bg-error! text-on-error! hover:opacity-90";
          return (
            <div key={tipo} role="group" aria-label={`Controles de ${nombre.toLowerCase()}`} className="flex min-w-0">
              <Button variante="secondary" className={`w-11! min-h-11! px-0! focus-visible:z-10 ${estadoMedio} ${soportaMedios ? "rounded-r-none!" : ""}`}
                icono={icono} aria-label={audio && microBloqueado ? "Micrófono bloqueado por el anfitrión" : nombre}
                aria-pressed={activo} disabled={!listo || !soportaMedios || (audio && microBloqueado)}
                aria-busy={ocupado} onClick={() => void cambiar(tipo)}>
                <span className="sr-only">{nombre}</span>
              </Button>
              {soportaMedios && <Button variante="secondary" icono="expand_more"
                className={`w-11! min-h-11! shrink-0 rounded-l-none! border-l-current! px-0! focus-visible:z-10 ${estadoMedio}`}
                aria-label={`Elegir ${nombre.toLowerCase()}`} aria-haspopup="dialog"
                aria-expanded={dispositivoAbierto === tipo} onClick={() => setPanel(tipo)}>
                <span className="sr-only">Elegir dispositivo</span>
              </Button>}
            </div>
          );
        })}
        <Button variante="secondary" className={`w-11! min-h-11! px-0! sm:w-auto! sm:px-3! ${estiloControl}`} icono="screen_share" aria-label="Compartir pantalla" aria-pressed={Boolean(locales.pantalla)} aria-describedby="estado-presentacion"
          disabled={!listo || !soportaPantalla}
          aria-busy={ocupado} onClick={() => void cambiar("pantalla")}>
          <span className="sr-only sm:not-sr-only">Compartir pantalla</span>
        </Button>
        <Button variante="secondary" icono="group" aria-haspopup="dialog" onClick={() => setPanel("participantes")}
          aria-label={`Participantes (${integrantes.length})`} className="w-auto min-h-11! min-w-11 gap-1! px-1.5! tabular-nums sm:px-3!">
          <span className="hidden sm:inline">Participantes</span><span>{integrantes.length}</span>
        </Button>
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
      <Modal abierto={panel === "participantes"} onCerrar={() => setPanel(null)} tituloId="titulo-participantes" lateral>
        <div className="space-y-4 p-space-md sm:p-space-lg">
          <div className="flex items-center justify-between gap-3">
            <h2 id="titulo-participantes" className="font-headline text-lg font-semibold">Participantes ({integrantes.length})</h2>
            <Button variante="secondary" icono="close" className="w-auto px-3!" aria-label="Cerrar participantes" onClick={() => setPanel(null)}><span className="sr-only">Cerrar</span></Button>
          </div>
          <p className="text-sm text-on-surface-variant">Silenciar a alguien cambia el audio que tú escuchas.</p>
          <ul className="space-y-2">
            {integrantes.map(({ uid: id, nombre, photoURL, propio, mic, cam, pantalla }) => {
              const silenciado = silenciados.includes(id);
              return (
                <li key={id} className="flex flex-wrap items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-low p-2">
                  <AvatarPerfil foto={propio && fotoPropia !== undefined ? fotoPropia : photoURL} nombre={nombre} redondo className="size-9 shrink-0 text-sm! [&_.material-symbols-outlined]:text-lg!" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold wrap-anywhere">{nombre}{propio && " (tú)"}</p>
                    {pantalla && <p className="text-xs font-semibold text-primary">Presentando</p>}
                  </div>
                  <span className="sr-only">Micrófono {mic ? "encendido" : "apagado"}. Cámara {cam ? "encendida" : "apagada"}.</span>
                  <Icon name={mic ? "mic" : "mic_off"} className={`text-[18px]! ${mic ? "text-secondary" : "text-error"}`} />
                  <Icon name={cam ? "videocam" : "videocam_off"} className={`text-[18px]! ${cam ? "text-secondary" : "text-error"}`} />
                  {!propio && <Button variante="secondary" icono={silenciado ? "volume_off" : "volume_up"}
                    className={estiloSilencio}
                    aria-pressed={silenciado} aria-label={`Silenciar el micrófono de ${nombre}`}
                    onClick={() => alternarSilencio(id)}>
                    <span className="sr-only">Silenciar micrófono</span>
                  </Button>}
                </li>
              );
            })}
          </ul>
        </div>
      </Modal>
      <Modal abierto={dispositivoAbierto !== null} onCerrar={() => setPanel(null)} tituloId="titulo-dispositivos">
        <div className="space-y-4 p-space-md sm:p-space-lg">
          <div className="flex items-center justify-between gap-3">
            <h2 id="titulo-dispositivos" className="font-headline text-lg font-semibold">Elegir {nombreDispositivo.toLowerCase()}</h2>
            <Button variante="secondary" icono="close" className="w-auto px-3!" aria-label="Cerrar selector" onClick={() => setPanel(null)}><span className="sr-only">Cerrar</span></Button>
          </div>
          <p className="text-sm text-on-surface-variant">Activa el dispositivo si el navegador aún no muestra las opciones disponibles.</p>
          {dispositivoAbierto && (
              <label className="block space-y-1 text-sm font-semibold">
                <span>{nombreDispositivo}</span>
                <select className="block min-h-11 w-full min-w-0 rounded-lg border border-outline bg-surface-container-lowest px-3 font-body font-normal"
                  value={seleccion[dispositivoAbierto]} aria-disabled={ocupado} onChange={e => void cambiar(dispositivoAbierto, e.target.value)}>
                  <option value="">Predeterminado del navegador</option>
                  {seleccion[dispositivoAbierto] && !opcionesDispositivo.some(d => d.deviceId === seleccion[dispositivoAbierto]) && <option value={seleccion[dispositivoAbierto]}>Dispositivo seleccionado (no disponible)</option>}
                  {opcionesDispositivo.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `${nombreDispositivo} ${i + 1}`}</option>)}
                </select>
              </label>
          )}
          <p role="status" className="text-sm text-on-surface-variant empty:sr-only">{ocupado ? "Cambiando dispositivo…" : aviso}</p>
        </div>
      </Modal>
    </>
  );
}
