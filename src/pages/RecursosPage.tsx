import { Link } from "react-router-dom";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useMisSalas } from "../hooks/useMisSalas";
import Button from "../components/ui/Button";

export default function RecursosPage() {
  useDocumentTitle("Recursos");
  const { estado, salas, reintentar } = useMisSalas();
  return (
    <section className="mx-auto w-full max-w-5xl space-y-4 px-margin-mobile py-space-lg md:px-margin">
      <h1 className="font-headline text-2xl font-semibold">Recursos</h1>
      <p className="text-on-surface-variant">Abre una sala y usa el botón Recursos para ver o compartir los enlaces de esa sesión.</p>
      {estado === "cargando" && <p role="status">Cargando tus salas…</p>}
      {estado === "error" && <Button variante="secondary" onClick={reintentar}>Volver a cargar mis salas</Button>}
      {estado === "listo" && salas.length === 0 && <p>Aún no has creado salas.</p>}
      {salas.length > 0 && <ul className="grid gap-3 sm:grid-cols-2">
        {salas.map(sala => <li key={sala.id}><Link to={`/salas/${sala.id}`}
          className="flex min-h-12 items-center rounded-xl border border-outline-variant bg-surface-container-lowest p-3 font-semibold text-primary wrap-anywhere hover:underline">
          {sala.nombre}
        </Link></li>)}
      </ul>}
      <Link to="/dashboard" className="inline-flex min-h-11 items-center font-semibold text-primary underline">Crear o unirme a una sala</Link>
    </section>
  );
}
