import { Link } from "react-router-dom";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function AyudaPage() {
  useDocumentTitle("Ayuda");

  return (
    <article className="mx-auto max-w-3xl space-y-6 px-margin-mobile py-10 text-on-surface">
      <h1 className="font-headline text-3xl font-semibold">Ayuda</h1>
      <section className="space-y-2">
        <h2 className="font-headline text-xl font-semibold">Crear o entrar a una sala</h2>
        <p>Inicia sesión y abre el panel. Puedes crear una sala o entrar con el ID que te compartió el anfitrión. Dentro de la sala puedes usar el chat.</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-headline text-xl font-semibold">Permisos de cámara y micrófono</h2>
        <p>Activa el dispositivo desde los controles de la sala. Si bloqueaste el permiso, abre la configuración del sitio en la barra de direcciones, permite el acceso y vuelve a intentarlo. Puedes seguir usando el chat mientras tanto.</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-headline text-xl font-semibold">Compartir pantalla</h2>
        <p>Selecciona «Compartir pantalla» y elige qué quieres mostrar en el selector del navegador. Para terminar, usa el control de la sala o el del navegador. Si el navegador no ofrece la función, prueba desde un computador.</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-headline text-xl font-semibold">Reportar una barrera</h2>
        <p>Describe la pantalla, la acción que intentabas realizar, el navegador y la tecnología de asistencia que usabas. Evita incluir contraseñas, tokens o datos personales.</p>
        <p><a href="https://github.com/MiniProyecto2/salon_colaboratico_front/issues" className="text-primary underline">Abrir el registro de incidencias en GitHub</a></p>
        <p><Link to="/accesibilidad" className="text-primary underline">Consultar la declaración de accesibilidad</Link></p>
      </section>
    </article>
  );
}
