import Button from "./ui/Button";
import type { ReactNode } from "react";
import LinkButton from "./ui/LinkButton";
import SelectorTema from "./SelectorTema";
import { useCopiar } from "../hooks/useCopiar";

export default function RoomHeader({ id, nombre, children }: { id: string; nombre?: string; children?: ReactNode }) {
  const copiar = useCopiar();

  return (
    <header className="sticky top-0 z-40 border-b border-outline-variant bg-surface-container-lowest/95 shadow-sm backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-space-xs px-space-sm py-space-xs lg:px-space-lg">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-primary">Salón de Estudio</p>
          <h1 className="font-headline font-semibold text-lg md:text-2xl wrap-anywhere">{nombre ?? `Sala ${id}`}</h1>
          <p className="text-sm text-on-surface-variant wrap-anywhere">ID de la sala <strong className="select-all">{id}</strong></p>
        </div>
        <div className="flex flex-wrap items-center gap-space-xs [&>*]:w-auto">
          <SelectorTema />
          {nombre && <Button variante="secondary" className="max-sm:w-12! max-sm:px-0!" icono="content_copy" aria-label="Copiar ID" onClick={() => void copiar(id, "ID")}><span className="max-sm:sr-only">Copiar ID</span></Button>}
          {children}
          <LinkButton to="/dashboard" variante="danger" icono="call_end" className="min-h-11 max-sm:px-3">
            Salir<span className="max-sm:sr-only"> de la sala</span>
          </LinkButton>
        </div>
      </div>
    </header>
  );
}
