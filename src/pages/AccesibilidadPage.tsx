import { Link } from "react-router-dom";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function AccesibilidadPage() {
  useDocumentTitle("Declaración de accesibilidad");

  return (
    <article className="mx-auto max-w-3xl space-y-6 px-margin-mobile py-10 text-on-surface">
      <h1 className="font-headline text-3xl font-semibold">Declaración de accesibilidad</h1>
      <p>El Salón de Estudio tiene como objetivo cumplir WCAG 2.2 nivel AA. La evaluación de conformidad está en curso.</p>
      <section className="space-y-2">
        <h2 className="font-headline text-xl font-semibold">Navegación y controles</h2>
        <p>Puedes usar Tab y Mayús + Tab para recorrer los controles. El enlace «Saltar al contenido principal» aparece al recibir el foco. Los controles de la sala identifican el estado del micrófono, la cámara y la presentación.</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-headline text-xl font-semibold">Limitaciones conocidas</h2>
        <p>Compartir pantalla depende de las funciones que ofrezca tu navegador. Las conversaciones de audio y video se pueden complementar con el chat de texto.</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-headline text-xl font-semibold">Ayuda y reporte de barreras</h2>
        <p>Consulta la <Link to="/ayuda" className="text-primary underline">guía de ayuda</Link> para resolver problemas de acceso y reportar una barrera.</p>
      </section>
    </article>
  );
}
