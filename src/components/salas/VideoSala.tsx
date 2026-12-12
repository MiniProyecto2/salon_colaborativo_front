import { useEffect, useRef, useState } from "react";
import Button from "../ui/Button";

type Props = {
  pista: MediaStreamTrack;
  audio?: MediaStreamTrack;
  presentacion?: boolean;
  silencio?: boolean;
};

export default function VideoSala({ pista, audio, presentacion = false, silencio = false }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [estado, setEstado] = useState<"esperando" | "demorado" | "bloqueado" | "visible">("esperando");
  const [sonido, setSonido] = useState(false);
  const conAudio = Boolean(audio) && !silencio;

  useEffect(() => {
    const elemento = videoRef.current;
    if (!elemento) return;
    const video = elemento;
    const stream = new MediaStream([pista]);
    streamRef.current = stream;
    // WebKit consulta el estado de silencio al asignar el MediaStream.
    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    let activo = true;
    let cuadro: number | undefined;
    let demora: number | undefined;

    function mostrar() {
      window.clearTimeout(demora);
      setEstado("visible");
    }

    function detectarCuadro() {
      if (typeof video.requestVideoFrameCallback !== "function") return;
      if (cuadro !== undefined) video.cancelVideoFrameCallback(cuadro);
      cuadro = video.requestVideoFrameCallback(mostrar);
    }

    function cargar() {
      if (typeof video.requestVideoFrameCallback !== "function" && video.videoWidth > 0) mostrar();
    }

    function esperar() {
      window.clearTimeout(demora);
      demora = window.setTimeout(() => {
        setEstado(estadoActual => estadoActual === "esperando" ? "demorado" : estadoActual);
      }, 4500);
      detectarCuadro();
    }

    function alSilenciarPista() {
      setEstado("esperando");
      esperar();
    }

    function reproducir() {
      void video.play().catch(() => { if (activo) setEstado("bloqueado"); });
    }

    video.addEventListener("loadeddata", cargar);
    pista.addEventListener("mute", alSilenciarPista);
    pista.addEventListener("unmute", reproducir);
    esperar();
    reproducir();

    return () => {
      activo = false;
      window.clearTimeout(demora);
      if (cuadro !== undefined) video.cancelVideoFrameCallback(cuadro);
      video.removeEventListener("loadeddata", cargar);
      pista.removeEventListener("mute", alSilenciarPista);
      pista.removeEventListener("unmute", reproducir);
      video.srcObject = null;
      streamRef.current = null;
    };
  }, [pista]);

  useEffect(() => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream || !audio || silencio) return;
    stream.addTrack(audio);
    return () => { stream.removeTrack(audio); };
  }, [pista, audio, silencio]);

  function reproducir() {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !conAudio;
    setSonido(conAudio);
    void video.play().catch(() => {
      video.muted = true;
      setSonido(false);
      setEstado("bloqueado");
    });
  }

  return (
    <>
      <video ref={videoRef} autoPlay muted={!conAudio || !sonido} playsInline aria-hidden="true"
        className={`absolute inset-0 h-full w-full ${presentacion ? "object-contain" : "object-cover"}`} />
      {estado !== "visible" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-space-xs bg-media-fondo p-space-sm text-center">
          {estado !== "bloqueado" && (
            <p role="status" className="text-sm">
              {estado === "esperando" ? "Esperando video…" : "Todavía no llega la imagen."}
            </p>
          )}
          {(presentacion || estado !== "esperando") && (
            <Button variante="secondary" icono="play_arrow" onClick={reproducir}>
              {presentacion ? "Ver presentación" : "Ver video"}
            </Button>
          )}
        </div>
      )}
      {conAudio && !sonido && estado === "visible" && (
        <div className="absolute right-2 bottom-2">
          <Button variante="secondary" icono="volume_up" onClick={reproducir}>Activar sonido</Button>
        </div>
      )}
    </>
  );
}
