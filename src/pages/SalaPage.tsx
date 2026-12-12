import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { io, type Socket } from "socket.io-client";
import PantallaEnConstruccion from "../components/PantallaEnConstruccion";
import MediosSala from "../components/salas/MediosSala";
import PizarraSala from "../components/salas/PizarraSala";
import HerramientasSala, { type Herramienta, type ModeracionSala } from "../components/salas/HerramientasSala";
import RoomHeader from "../components/RoomHeader";
import ModalEliminarSala from "../components/salas/ModalEliminarSala";
import ModalRenombrarSala from "../components/salas/ModalRenombrarSala";
import Alert from "../components/ui/Alert";
import Button from "../components/ui/Button";
import Modal from "../components/ui/Modal";
import TextField from "../components/ui/TextField";
import { useAvisos } from "../hooks/useAvisos";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { useSesion } from "../hooks/useSesion";
import type { Participante } from "../lib/mediosSala";
import { mostrarSala, URL_TIEMPO_REAL, type SalaApi } from "../lib/salas";

const ERROR_CONEXION = "No pudimos conectarte a la sala. Revisa tu conexión e inténtalo de nuevo.";
const ERROR_HISTORIAL = "No pudimos cargar el historial. Vuelve a intentarlo.";
const ERROR_ENVIO = "No pudimos enviar el mensaje. Revisa tu conexión e inténtalo de nuevo.";
const hora = new Intl.DateTimeFormat("es-CO", { hour: "2-digit", minute: "2-digit" });

type SalaActiva = SalaApi & { anfitrion: boolean };
type Cursor = { id: string; seconds: number; nanoseconds: number };
type Mensaje = Pick<Participante, "uid" | "nombre"> & { id: string; texto: string; fecha: string; cursor: Cursor };
type Pagina = { mensajes: Mensaje[]; hayAnteriores: boolean };
type Historial = { pagina?: Pagina | null; error?: string; espera?: boolean; moderacion?: ModeracionSala };
const MODERACION_INICIAL: ModeracionSala = { espera: false, dibujo: true, pendientes: [], micros: [] };

function ordenar(actuales: Mensaje[], nuevos: Mensaje[]) {
  return [...new Map([...actuales, ...nuevos].map((mensaje) => [mensaje.id, mensaje])).values()]
    .sort((a, b) => a.cursor.seconds - b.cursor.seconds || a.cursor.nanoseconds - b.cursor.nanoseconds
      || (a.id < b.id ? -1 : Number(a.id > b.id)));
}

function InteriorSala({ id }: { id: string }) {
  const { usuario, perfil } = useSesion();
  const { mostrar } = useAvisos();
  const navegar = useNavigate();
  const [sala, setSala] = useState<SalaActiva | null>(null);
  const [estado, setEstado] = useState<"cargando" | "conectado" | "error" | "espera">("cargando");
  const [error, setError] = useState(ERROR_CONEXION);
  const [personas, setPersonas] = useState<Participante[]>([]);
  const [anuncio, setAnuncio] = useState("");
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const [cargandoHistorial, setCargandoHistorial] = useState(true);
  const [errorHistorial, setErrorHistorial] = useState<string | null>(null);
  const [borrador, setBorrador] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [hayNuevos, setHayNuevos] = useState(false);
  const [modal, setModal] = useState<"editar" | "eliminar" | null>(null);
  const conexion = useRef<Socket | null>(null);
  const chat = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const cercaDelFinal = useRef(true);
  const alturaAnterior = useRef(0);
  const pendiente = useRef<{ id: string; texto: string } | null>(null);
  useDocumentTitle(sala?.nombre ?? `Sala ${id}`);
  const [chatAbierto, setChatAbierto] = useState(false);
  const [pizarraAbierta, setPizarraAbierta] = useState(false);
  const [herramienta, setHerramienta] = useState<Herramienta | null>(null);
  const [moderacion, setModeracion] = useState(MODERACION_INICIAL);
  const escritorio = useMediaQuery("(min-width: 64rem)");
  const botonChat = useRef<HTMLButtonElement>(null);
  const [sinLeer, setSinLeer] = useState(false);
  const [socketMedios, setSocketMedios] = useState<Socket | null>(null);
  const [entradaAV, setEntradaAV] = useState(0);
  const chatAbiertoRef = useRef(false);

  useEffect(() => {
    chatAbiertoRef.current = chatAbierto;
    if (chatAbierto) {
      requestAnimationFrame(() => { if (chat.current) chat.current.scrollTop = chat.current.scrollHeight; });
    }
  }, [chatAbierto, escritorio]);

  useEffect(() => {
    if (!URL_TIEMPO_REAL || !usuario) return;
    const socket = io(URL_TIEMPO_REAL, {
      autoConnect: false,
      forceNew: true,
      timeout: 12000,
      auth: (callback) => {
        void usuario.getIdToken().then((token) => callback({ token, mediosSeparados: true }), () => callback({ token: "" }));
      },
    });
    conexion.current = socket;
    let anteriores: Participante[] = [];

    function fallar(texto = ERROR_CONEXION) {
      setSocketMedios(null);
      anteriores = [];
      setAnuncio("");
      setError(texto);
      setEstado("error");
      setPersonas([]);
      setCargandoHistorial(false);
    }

    function unirse() {
      setEstado("cargando");
      setCargandoHistorial(true);
      setErrorHistorial(null);
      setCursor(null);
      socket.timeout(15000).emit("room:join", id, (fallo: Error | null, respuesta: Historial) => {
        if (!socket.connected || fallo) {
          if (fallo && socket.connected) {
            socket.disconnect();
            fallar();
          }
          return;
        }
        if (respuesta.error) {
          socket.disconnect();
          fallar(respuesta.error);
          return;
        }
        if (respuesta.espera) {
          setEstado("espera");
          return;
        }
        setModeracion(respuesta.moderacion ?? MODERACION_INICIAL);
        setEstado("conectado");
        setEntradaAV(valor => valor + 1);
        setSocketMedios(socket);
        setCargandoHistorial(false);
        if (respuesta.pagina) {
          const { mensajes: lista, hayAnteriores } = respuesta.pagina;
          setMensajes((previos) => ordenar(previos, lista));
          setCursor(hayAnteriores ? lista[0].cursor : null);
        } else setErrorHistorial(ERROR_HISTORIAL);
      });
    }
    socket.on("connect", unirse);
    socket.on("room:admitted", unirse);
    socket.on("room:expelled", () => {
      socket.disconnect();
      mostrar("El anfitrión retiró tu acceso a esta sesión.", "info");
      navegar("/dashboard", { replace: true });
    });
    socket.on("moderacion:estado", setModeracion);
    socket.on("room:updated", setSala);
    socket.on("room:participants", (nuevos: Participante[]) => {
      const cambios = [
        ...nuevos.filter(p => p.uid !== usuario.uid && !anteriores.some(a => a.uid === p.uid))
          .map(p => `${p.nombre} entró a la sala.`),
        ...anteriores.filter(p => !nuevos.some(a => a.uid === p.uid))
          .map(p => `${p.nombre} salió de la sala.`),
      ];
      anteriores = nuevos;
      if (cambios.length) setAnuncio(cambios.join(" "));
      setPersonas(nuevos);
    });
    socket.on("room:message", (mensaje: Mensaje) => {
      if (mensaje.uid !== usuario.uid && !cercaDelFinal.current) setHayNuevos(true);
      if (mensaje.uid !== usuario.uid && !chatAbiertoRef.current) setSinLeer(true);
      setMensajes((previos) => ordenar(previos, [mensaje]));
    });
    socket.on("room:closed", () => {
      mostrar("El anfitrión eliminó la sala.", "info");
      navegar("/dashboard", { replace: true });
    });
    socket.on("room:error", (texto: string) => { socket.disconnect(); fallar(texto); });
    socket.on("connect_error", () => fallar());
    socket.on("disconnect", (motivo) => {
      if (motivo === "io client disconnect") return;
      fallar();
      if (motivo === "io server disconnect") socket.connect();
    });
    socket.connect();
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      conexion.current = null;
    };
  }, [id, mostrar, navegar, usuario]);

  useLayoutEffect(() => {
    const panel = chat.current;
    if (!panel) return;
    if (alturaAnterior.current) {
      panel.scrollTop += panel.scrollHeight - alturaAnterior.current;
      alturaAnterior.current = 0;
    } else if (cercaDelFinal.current) panel.scrollTop = panel.scrollHeight;
  }, [mensajes]);

  function bajar() {
    if (chat.current) chat.current.scrollTop = chat.current.scrollHeight;
    cercaDelFinal.current = true;
    setHayNuevos(false);
  }

  function cargar(antes: Cursor | null) {
    if (cargandoHistorial || estado !== "conectado") return;
    setCargandoHistorial(true);
    setErrorHistorial(null);
    conexion.current?.timeout(12000).emit("room:history", antes, (fallo: Error | null, respuesta: Historial) => {
      setCargandoHistorial(false);
      if (fallo || !respuesta.pagina) {
        setErrorHistorial(ERROR_HISTORIAL);
        return;
      }
      const { mensajes: lista, hayAnteriores } = respuesta.pagina;
      if (antes && chat.current) alturaAnterior.current = chat.current.scrollHeight;
      setMensajes((previos) => ordenar(previos, lista));
      setCursor(hayAnteriores ? lista[0].cursor : null);
    });
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    const texto = borrador.trim();
    if (!texto || enviando || estado !== "conectado" || !conexion.current) return;
    if (pendiente.current?.texto !== texto) pendiente.current = { id: crypto.randomUUID(), texto };
    setEnviando(true);
    setErrorEnvio(null);
    conexion.current.timeout(12000).emit("room:send", pendiente.current,
      (fallo: Error | null, respuesta: { mensaje?: Mensaje; error?: string }) => {
        setEnviando(false);
        if (fallo || !respuesta.mensaje) {
          setErrorEnvio(fallo ? ERROR_ENVIO : respuesta.error ?? ERROR_ENVIO);
          return;
        }
        pendiente.current = null;
        setBorrador((actual) => actual.trim() === texto ? "" : actual);
        const mensaje = respuesta.mensaje;
        bajar();
        setMensajes((previos) => ordenar(previos, [mensaje]));
        campo.current?.focus();
      });
  }

  const datosModal = sala ? { ...mostrarSala(sala), presentes: personas.length } : null;

  function cerrarChat() {
    setChatAbierto(false);
    if (escritorio) botonChat.current?.focus();
  }

  const controlChat = (
    <Button ref={botonChat} variante="secondary" className="relative w-11! min-h-11! px-0! aria-expanded:border-secondary aria-expanded:bg-secondary-fixed aria-expanded:text-on-secondary-fixed sm:w-auto! sm:px-3!" icono="chat"
      aria-expanded={chatAbierto} aria-controls={chatAbierto ? "chat-sala" : undefined}
      aria-haspopup={escritorio ? undefined : "dialog"}
      onClick={() => {
        if (chatAbierto) cerrarChat();
        else { setSinLeer(false); setChatAbierto(true); }
      }}>
      <span className="sr-only sm:not-sr-only">Chat</span>
      {sinLeer && <><span aria-hidden="true" className="absolute right-1 top-1 size-2 rounded-full bg-secondary" /><span className="sr-only">, mensajes nuevos</span></>}
    </Button>
  );

  const panelChat = (
    <section id="chat-sala" aria-labelledby="titulo-chat" className="flex h-full min-w-0 flex-col gap-space-sm p-space-md">
      <div className="flex items-center justify-between gap-space-xs border-b border-outline-variant pb-space-xs">
        <h2 id="titulo-chat" className="flex items-center gap-space-xs font-headline text-headline-sm font-semibold">
          <span className="material-symbols-outlined text-secondary" aria-hidden="true">chat</span>
          Chat de la sala
        </h2>
        <Button variante="secondary" className="w-12! px-0!" icono="close" aria-label="Cerrar chat" onClick={cerrarChat}>
          <span className="sr-only">Cerrar chat</span>
        </Button>
      </div>
      {cursor && (
        <Button variante="secondary" disabled={estado !== "conectado"} cargando={cargandoHistorial} textoCargando="Cargando historial…" onClick={() => cargar(cursor)}>
          Cargar mensajes anteriores
        </Button>
      )}
      {cargandoHistorial && !cursor && <p role="status" className="text-sm">Cargando historial…</p>}
      <div ref={chat} role="log" aria-label="Mensajes de la sala" tabIndex={0}
        className="h-[min(40dvh,26rem)] overflow-auto rounded-lg p-space-xs focus-visible:outline-3 focus-visible:outline-primary-container lg:h-0 lg:min-h-28 lg:flex-1"
        onScroll={(event) => {
          const panel = event.currentTarget;
          cercaDelFinal.current = panel.scrollHeight - panel.scrollTop - panel.clientHeight < 48;
          if (cercaDelFinal.current) setHayNuevos(false);
        }}>
        {!cargandoHistorial && !errorHistorial && !mensajes.length && <p>Aún no hay mensajes. Envía el primero.</p>}
        {mensajes.length > 0 && (
          <ol className="flex flex-col gap-space-xs">
            {mensajes.map((mensaje) => {
              const propio = mensaje.uid === usuario?.uid;
              return (
                <li key={mensaje.id} className={`max-w-[90%] rounded-xl border border-outline-variant p-space-sm wrap-anywhere ${propio ? "self-end bg-primary-fixed" : "self-start bg-surface-container-low"}`}>
                  <p className="text-sm text-on-surface-variant">
                    <strong className="text-primary">{mensaje.nombre}{propio ? " (tú)" : ""}</strong>{" · "}
                    <time dateTime={mensaje.fecha}>{hora.format(new Date(mensaje.fecha))}</time>
                  </p>
                  <p className="whitespace-pre-wrap">{mensaje.texto}</p>
                </li>
              );
            })}
          </ol>
        )}
      </div>
      {hayNuevos && <Button variante="secondary" onClick={bajar}>Mensajes nuevos</Button>}
      <form noValidate onSubmit={enviar} className="flex shrink-0 items-end gap-space-xs border-t border-outline-variant pt-space-sm">
        <div className="min-w-0 flex-1">
          <TextField ref={campo} etiqueta="Escribe un mensaje" valor={borrador} autoComplete="off"
            onCambio={(valor) => { setBorrador(valor); setErrorEnvio(null); }} maxLength={1000} error={errorEnvio} />
        </div>
        <span role="status" className="sr-only">{enviando ? "Enviando mensaje…" : errorEnvio}</span>
        <Button type="submit" className="w-12! shrink-0 px-0!" icono="send" aria-label="Enviar mensaje"
          cargando={enviando} disabled={estado !== "conectado" || !borrador.trim()}><span className="sr-only">Enviar mensaje</span></Button>
      </form>
    </section>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <RoomHeader id={id} nombre={sala?.nombre}>
        {sala?.anfitrion && (
          <details className="relative">
            <summary className="flex min-h-11 cursor-pointer items-center rounded-md border border-outline px-3 text-sm font-semibold focus-visible:outline-3 focus-visible:outline-primary-container">
              Gestionar sala
            </summary>
            <div className="absolute right-0 z-10 mt-2 grid w-56 gap-space-xs rounded-lg border border-outline-variant bg-surface-container-lowest p-space-xs shadow-sm">
              <Button variante="secondary" icono="edit" onClick={() => setModal("editar")}>Editar nombre</Button>
              {socketMedios && <Button variante="secondary" icono="shield_person" onClick={() => setHerramienta("Moderación")}>
                Moderación{moderacion.pendientes.length > 0 ? ` (${moderacion.pendientes.length} en espera)` : ""}
              </Button>}
              <Button variante="secondary" icono="delete" className="text-error" onClick={() => setModal("eliminar")}>Eliminar sala</Button>
            </div>
          </details>
        )}
      </RoomHeader>

      <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-space-xs px-space-md">
        {estado === "error" && (
          <div className="pointer-events-auto w-full max-w-lg shadow-lg">
            <Alert tipo="error" titulo="Sin conexión con la sala">
              <span className="mb-2 block">{error}</span>
              <Button variante="secondary" onClick={() => { setEstado("cargando"); conexion.current?.connect(); }}>Volver a conectar</Button>
            </Alert>
          </div>
        )}
        {errorHistorial && (
          <div className="pointer-events-auto w-full max-w-lg shadow-lg">
            <Alert tipo="error" titulo={errorHistorial}>
              <Button variante="secondary" disabled={estado !== "conectado"} onClick={() => cargar(cursor)}>Reintentar</Button>
            </Alert>
          </div>
        )}
      </div>

      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col p-space-sm lg:p-space-lg">
        {estado !== "conectado" && (
          <p role="status" className="flex items-center gap-space-xs text-sm text-on-surface-variant">
            <span className={`size-2 rounded-full ${estado === "error" ? "bg-error" : "bg-outline"}`} aria-hidden="true" />
            {estado === "cargando" ? "Conectando a la sala…" : estado === "espera" ? "En la sala de espera. El anfitrión debe admitir tu entrada." : "Sin conexión"}
          </p>
        )}

        {sala && (
          <div className={`grid min-w-0 flex-1 grid-rows-[minmax(min-content,1fr)_auto] gap-space-sm lg:gap-space-md ${escritorio && chatAbierto ? "lg:grid-cols-[minmax(0,1fr)_20rem]" : "grid-cols-1"}`}>
            <p className="sr-only" role="status">{anuncio}</p>
            {estado === "conectado" && socketMedios && usuario
                ? <MediosSala key={entradaAV} socket={socketMedios} personas={personas} uid={usuario.uid}
                    microBloqueado={moderacion.micros.includes(usuario.uid)}
                    fotoPropia={perfil?.photoURL} acciones={<>{controlChat}
                      <Button variante="secondary" icono="draw" className="w-11! min-h-11! px-0! sm:w-auto! sm:px-3!"
                        aria-haspopup="dialog" onClick={() => setPizarraAbierta(true)}>
                        <span className="sr-only sm:not-sr-only">Pizarra</span>
                      </Button>
                      <Button variante="secondary" icono="timer" className="w-11! min-h-11! px-0!" aria-haspopup="dialog" onClick={() => setHerramienta("Pomodoro")}>
                        <span className="sr-only">Pomodoro</span>
                      </Button>
                      <Button variante="secondary" icono="library_books" className="w-11! min-h-11! px-0!" aria-haspopup="dialog" onClick={() => setHerramienta("Recursos")}>
                        <span className="sr-only">Recursos</span>
                      </Button>
                    </>} />
                : <div className="self-start">{controlChat}</div>}

            {escritorio && chatAbierto && (
              <aside
                aria-label="Panel de chat"
                className="col-start-2 row-start-1 min-h-0 rounded-xl border border-outline-variant bg-surface-container-lowest shadow-sm"
                onKeyDown={(evento) => {
                  if (evento.key === "Escape" && !evento.defaultPrevented) {
                    evento.preventDefault();
                    cerrarChat();
                  }
                }}
              >
                {panelChat}
              </aside>
            )}
          </div>
        )}
      </div>

      {!escritorio && <Modal abierto={chatAbierto} onCerrar={cerrarChat} tituloId="titulo-chat">{panelChat}</Modal>}
      <Modal abierto={pizarraAbierta && socketMedios !== null} onCerrar={() => setPizarraAbierta(false)}
        tituloId="titulo-pizarra" ancho="xl">
        {socketMedios && <PizarraSala socket={socketMedios} permitirDibujo={sala?.anfitrion || moderacion.dibujo} onCerrar={() => setPizarraAbierta(false)} />}
      </Modal>
      <Modal abierto={herramienta !== null && socketMedios !== null} onCerrar={() => setHerramienta(null)} tituloId="titulo-herramienta" ancho="lg">
        {herramienta && socketMedios && usuario && <HerramientasSala key={herramienta} socket={socketMedios}
          herramienta={herramienta} anfitrion={Boolean(sala?.anfitrion)} personas={personas} uid={usuario.uid}
          moderacion={moderacion} onCerrar={() => setHerramienta(null)} />}
      </Modal>
      <ModalRenombrarSala sala={modal === "editar" ? datosModal : null} onCerrar={() => setModal(null)} onGuardada={() => {}} />
      <ModalEliminarSala sala={modal === "eliminar" ? datosModal : null} onCerrar={() => setModal(null)} onEliminada={() => navegar("/dashboard", { replace: true })} />
    </div>
  );
}



export default function SalaPage() {
  const { id = "" } = useParams();
  if (!URL_TIEMPO_REAL) {
    return <PantallaEnConstruccion titulo={`Sala ${id}`.trim()} sprint={3}
      descripcion="Aquí estarán el chat y los participantes de la sala."
      volverA={{ to: "/dashboard", texto: "Volver al panel" }} />;
  }
  return <InteriorSala key={id} id={id} />;
}
