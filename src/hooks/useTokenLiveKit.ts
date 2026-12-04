import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { apiFetch } from "../lib/api";

export function useTokenLiveKit(salaId: string, usuario: User | null) {
  const [datos, setDatos] = useState<{ token: string; url: string } | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!usuario) return;
    let cancelado = false;
    setError(false);
    apiFetch<{ token: string; serverUrl: string }>(
      `/rooms/${encodeURIComponent(salaId)}/livekit-token`,
      { method: "POST" },
    )
      .then(({ token, serverUrl }) => { if (!cancelado) setDatos({ token, url: serverUrl }); })
      .catch(() => { if (!cancelado) setError(true); });
    return () => { cancelado = true; };
  }, [salaId, usuario]);

  return { token: datos?.token, url: datos?.url, error };
}