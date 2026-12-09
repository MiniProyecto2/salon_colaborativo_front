import { useSesion } from "../hooks/useSesion";
import LinkButton from "./ui/LinkButton";

export default function AccionesAcceso({ anchoCompleto = false }: { anchoCompleto?: boolean }) {
  const { fase, saliendo } = useSesion();

  if (saliendo || fase === "cargando" || fase === "verificando") return null;
  if (fase === "sin-perfil") {
    return <LinkButton to="/registro/nombre-de-usuario" anchoCompleto={anchoCompleto}>Completar perfil</LinkButton>;
  }
  if (fase !== "sin-sesion") {
    return <LinkButton to="/dashboard" icono="arrow_forward" anchoCompleto={anchoCompleto}>Ir al Panel</LinkButton>;
  }

  return (
    <>
      <LinkButton to="/registro" icono="arrow_forward" anchoCompleto={anchoCompleto}>Registrarse</LinkButton>
      <LinkButton to="/iniciar-sesion" variante="secondary" anchoCompleto={anchoCompleto}>Iniciar sesión</LinkButton>
    </>
  );
}
