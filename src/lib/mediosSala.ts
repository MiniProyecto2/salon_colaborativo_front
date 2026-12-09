import type { Socket } from "socket.io-client";

export type Medios = { mic: boolean; cam: boolean; pantalla: boolean };
export type Participante = { uid: string; nombre: string; photoURL?: string | null };
export type PersonaAV = Participante & Medios & { id: string };
type Senal = { origen: string; descripcion?: RTCSessionDescriptionInit; candidato?: RTCIceCandidateInit };
type Par = {
  pc: RTCPeerConnection;
  candidatos: RTCIceCandidateInit[];
  cola: Promise<void>;
};

export function conectarMedios(socket: Socket, eventos: {
  lista: (personas: PersonaAV[]) => void;
  pista: (id: string, track: MediaStreamTrack) => void;
  listo: () => void;
  error: (mensaje: string) => void;
}) {
  const pares = new Map<string, Par>();
  let iceServers: RTCIceServer[] = [];
  let activos = new Set<string>();
  let cerrado = false;
  const pistas: Record<"audio" | "video", MediaStreamTrack | null> = { audio: null, video: null };

  function errorConexion() {
    if (!cerrado) eventos.error("No pudimos conectar el audio o video. Sal de la sala y vuelve a entrar. Puedes seguir usando el chat.");
  }

  function reemplazar(pc: RTCPeerConnection) {
    return Promise.all(pc.getTransceivers().map(transceptor => {
      const tipo = transceptor.receiver.track.kind as keyof typeof pistas;
      return transceptor.sender.replaceTrack(pistas[tipo]);
    }));
  }

  function crear(id: string) {
    const pc = new RTCPeerConnection({ iceServers });
    const par: Par = { pc, candidatos: [], cola: Promise.resolve() };
    pares.set(id, par);
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) socket.emit("av:signal", { destino: id, candidato: candidate.toJSON() });
    };
    pc.ontrack = ({ track }) => eventos.pista(id, track);
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") errorConexion();
    };
    return par;
  }

  function lista(personas: PersonaAV[]) {
    if (cerrado) return;
    activos = new Set(personas.map(({ id }) => id));
    eventos.lista(personas);
    for (const [id, par] of pares) {
      if (!activos.has(id)) {
        par.pc.close();
        pares.delete(id);
      }
    }
    for (const id of activos) {
      if (!socket.id || id <= socket.id || pares.has(id)) continue;
      const par = crear(id);
      par.cola = (async () => {
        par.pc.addTransceiver("audio", { direction: "sendrecv" });
        par.pc.addTransceiver("video", { direction: "sendrecv" });
        await reemplazar(par.pc);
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
        for (const pendiente of par.candidatos.splice(0)) await pc.addIceCandidate(pendiente);
        if (descripcion.type === "offer") {
          for (const transceptor of pc.getTransceivers()) transceptor.direction = "sendrecv";
          await reemplazar(pc);
          await pc.setLocalDescription(await pc.createAnswer());
          if (!cerrado && activos.has(origen)) socket.emit("av:signal", { destino: origen, descripcion: pc.localDescription });
        }
      } else if (candidato) {
        if (pc.remoteDescription) await pc.addIceCandidate(candidato);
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
    async publicar(tipo: keyof typeof pistas, pista: MediaStreamTrack | null) {
      pistas[tipo] = pista;
      await Promise.all([...pares.values()].map(({ pc }) => reemplazar(pc).catch(errorConexion)));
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
