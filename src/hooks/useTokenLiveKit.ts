import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { apiFetch } from "../lib/api";

export function useTokenLiveKit(salaId: string, usuario: User | null) {
  const [resultado, setResultado] = useState<{
    salaId: string; usuario: User; token?: string; url?: string; error: boolean;
  } | null>(null);

  useEffect(() => {
    if (!usuario) return;
    let cancelado = false;
    apiFetch<{ token: string; serverURL: string }>(
      `/rooms/${encodeURIComponent(salaId)}/livekit-token`,
      { method: "POST" },
    )
      .then(({ token, serverURL }) => {
        if (!cancelado) setResultado({ salaId, usuario, token, url: serverURL, error: false });
      })
      .catch(() => { if (!cancelado) setResultado({ salaId, usuario, error: true }); });
    return () => { cancelado = true; };
  }, [salaId, usuario]);

  const actual = resultado?.salaId === salaId && resultado.usuario === usuario ? resultado : null;
  return { token: actual?.token, url: actual?.url, error: actual?.error ?? false };
}
