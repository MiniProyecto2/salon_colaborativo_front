import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import GuardiaSesion from "./components/GuardiaSesion";
import PrivateLayout from "./layouts/PrivateLayout";
import PublicLayout from "./layouts/PublicLayout";
import RoomLayout from "./layouts/RoomLayout";
import AccesibilidadPage from "./pages/AccesibilidadPage";
import AyudaPage from "./pages/AyudaPage";
import BienvenidaPage from "./pages/BienvenidaPage";
import DashboardPage from "./pages/DashboardPage";
import DiagnosticoPage from "./pages/DiagnosticoPage";
import IniciarSesionPage from "./pages/IniciarSesionPage";
import MisSalasPage from "./pages/MisSalasPage";
import NoEncontradaPage from "./pages/NoEncontradaPage";
import NombreDeUsuarioPage from "./pages/NombreDeUsuarioPage";
import PerfilPage from "./pages/PerfilPage";
import PizarraPage from "./pages/PizarraPage";
import RecursosPage from "./pages/RecursosPage";
import RegistroManualPage from "./pages/RegistroManualPage";
import RegistroPage from "./pages/RegistroPage";
import Spinner from "./components/ui/Spinner";

const SalaPage = lazy(() => import("./pages/SalaPage"));

export default function App() {
  return (
    <Routes>
      {/* Pantallas públicas */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<GuardiaSesion modo="invitado"><BienvenidaPage /></GuardiaSesion>} />
        <Route path="/iniciar-sesion" element={<IniciarSesionPage />} />
        <Route path="/registro" element={<RegistroPage />} />
        <Route path="/registro/manual" element={<RegistroManualPage />} />
        <Route path="/registro/nombre-de-usuario" element={<NombreDeUsuarioPage />} />
        <Route path="/ayuda" element={<AyudaPage />} />
        <Route path="/accesibilidad" element={<AccesibilidadPage />} />
        <Route path="/diagnostico-sistema" element={<DiagnosticoPage />} />
        <Route path="*" element={<NoEncontradaPage />} />
      </Route>

      {/* Pantallas privadas: exigen sesión (ver GuardiaSesion) */}
      <Route element={<PrivateLayout />}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/perfil" element={<PerfilPage />} />
        <Route path="/mis-salas" element={<MisSalasPage />} />
        <Route path="/pizarra" element={<PizarraPage />} />
        <Route path="/recursos" element={<RecursosPage />} />
      </Route>

      {/* Sala: encabezado propio, sin navegación general */}
      <Route element={<RoomLayout />}>
        <Route path="/salas/:id" element={<Suspense fallback={<p role="status" className="p-4 flex items-center gap-2"><Spinner pequeno /> Abriendo la sala…</p>}><SalaPage /></Suspense>} />
      </Route>
    </Routes>
  );
}
