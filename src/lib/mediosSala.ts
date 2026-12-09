import type { Socket } from "socket.io-client";

export type Medios = { mic: boolean; cam: boolean; pantalla: boolean; audioPantalla?: boolean };
export type Participante = { uid: string; nombre: string; photoURL?: string | null };
export type PersonaAV = Participante & Medios & { id: string; mediosSeparados?: boolean };
export const canalesMedios = ["audio", "video", "pantalla", "audioPantalla"] as const;
export type CanalMedios = typeof canalesMedios[number];
type Senal = { origen: string; descripcion?: RTCSessionDescriptionInit; candidato?: RTCIceCandidateInit };
type Par = {
  pc: RTCPeerConnection;
  mediosSeparados: boolean;
  candidatos: RTCIceCandidateInit[];
  cola: Promise<void>;
};

export function conectarMedios(socket: Socket, eventos: {
  lista: (personas: PersonaAV[]) => void;
  pista: (id: string, canal: CanalMedios, track: MediaStreamTrack) => void;
  listo: () => void;
  error: (mensaje: string) => void;
}) {
  const pares = new Map<string, Par>();
  let iceServers: RTCIceServer[] = [];
  let activos = new Map<string, PersonaAV>();
  let cerrado = false;
  let pistas: Partial<Record<CanalMedios, MediaStreamTrack>> = {};
  const usaTurn = () => iceServers.some(servidor => [servidor.urls].flat().some(url => /^turns?:/.test(url)));

  function errorConexion() {
    if (cerrado) return;
    eventos.error(usaTurn()
      ? "No pudimos conectar el audio o video entre dispositivos. Vuelve a entrar a la sala. El chat sigue disponible."
      : "No se pudo establecer la conexión directa de audio y video. Prueba en la misma red. Algunas redes requieren un servidor TURN. El chat sigue disponible.");
  }

  async function agregarCandidato(pc: RTCPeerConnection, candidato: RTCIceCandidateInit) {
    // Un candidato rechazado no debe impedir el uso de las otras rutas ni la respuesta SDP.
    await pc.addIceCandidate(candidato).catch(() => undefined);
  }

  function reemplazar(par: Par) {
    return Promise.all(par.pc.getTransceivers().map((transceptor, indice) => {
      const canal = canalesMedios[indice];
      const pista = canal === "video" && !par.mediosSeparados ? pistas.pantalla ?? pistas.video : pistas[canal];
      return transceptor.sender.replaceTrack(pista ?? null);
    }));
  }

  function crear(id: string) {
    const pc = new RTCPeerConnection({ iceServers });
    const par: Par = { pc, mediosSeparados: activos.get(id)?.mediosSeparados === true, candidatos: [], cola: Promise.resolve() };
    pares.set(id, par);
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) socket.emit("av:signal", { destino: id, candidato: candidate.toJSON() });
    };
    pc.ontrack = ({ track, transceiver }) => {
      const indice = pc.getTransceivers().findIndex(actual => actual === transceiver || actual.receiver.track === track);
      const canal = canalesMedios[indice];
      if (canal) eventos.pista(id, canal, track);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") errorConexion();
    };
    return par;
  }

  function lista(personas: PersonaAV[]) {
    if (cerrado) return;
    activos = new Map(personas.map(persona => [persona.id, persona]));
    eventos.lista(personas);
    for (const [id, par] of pares) {
      if (!activos.has(id)) {
        par.pc.close();
        pares.delete(id);
      }
    }
    for (const id of activos.keys()) {
      if (!socket.id || id <= socket.id || pares.has(id)) continue;
      const par = crear(id);
      par.cola = (async () => {
        par.pc.addTransceiver("audio", { direction: "sendrecv" });
        par.pc.addTransceiver("video", { direction: "sendrecv" });
        if (par.mediosSeparados) {
          par.pc.addTransceiver("video", { direction: "sendrecv" });
          par.pc.addTransceiver("audio", { direction: "sendrecv" });
        }
        await reemplazar(par);
        await par.pc.setLocalDescription(await par.pc.createOffer());
        if (!cerrado && activos.has(id)) socket.emit("av:signal", { destino: id, descripcion: par.pc.localDescription });
      })().catch(errorConexion);
    }
  }

  function senal({ origen, descripcion, candidato }: Senal) {
    if (cerrado || !activos.has(origen)) return;
    const par = pares.get(origen) ?? crear(origen);
    par.cola = par.cola.then(async () => {
      const { pc } = par;
      if (cerrado || pc.signalingState === "closed") return;
      if (descripcion) {
        await pc.setRemoteDescription(descripcion);
        for (const pendiente of par.candidatos.splice(0)) await agregarCandidato(pc, pendiente);
        if (descripcion.type === "offer") {
          for (const transceptor of pc.getTransceivers()) transceptor.direction = "sendrecv";
          await reemplazar(par);
          await pc.setLocalDescription(await pc.createAnswer());
          if (!cerrado && activos.has(origen)) socket.emit("av:signal", { destino: origen, descripcion: pc.localDescription });
        }
      } else if (candidato) {
        if (pc.remoteDescription) await agregarCandidato(pc, candidato);
        else par.candidatos.push(candidato);
      }
    }).catch(errorConexion);
  }

  socket.on("av:participants", lista);
  socket.on("av:signal", senal);
  socket.timeout(8000).emit("av:join", (fallo: Error | null, datos: { iceServers: RTCIceServer[] }) => {
    if (cerrado) return;
    if (fallo || !datos) return errorConexion();
    iceServers = datos.iceServers;
    eventos.listo();
  });
  return {
    async publicar(nuevas: typeof pistas) {
      pistas = nuevas;
      await Promise.all([...pares.values()].map(par => reemplazar(par).catch(errorConexion)));
    },
    estado(cambio: Partial<Medios>) {
      return new Promise<boolean>(resolve => {
        if (cerrado || !socket.connected) return resolve(false);
        socket.timeout(5000).emit("av:state", cambio, (fallo: Error | null, resultado?: { aceptado: boolean }) =>
          resolve(!cerrado && !fallo && resultado?.aceptado === true));
      });
    },
    cerrar() {
      cerrado = true;
      socket.off("av:participants", lista);
      socket.off("av:signal", senal);
      if (socket.connected) socket.emit("av:leave");
      for (const { pc } of pares.values()) pc.close();
      pares.clear();
    },
  };
}
