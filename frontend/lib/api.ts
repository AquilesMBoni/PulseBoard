let accessToken: string | null =
  typeof window !== "undefined" ? sessionStorage.getItem("pb_token") : null;

export const getToken = () => accessToken;

export const setToken = (t: string | null) => {
  accessToken = t;
  if (typeof window !== "undefined") {
    if (t) sessionStorage.setItem("pb_token", t);
    else sessionStorage.removeItem("pb_token");
  }
};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

let refreshPromise: Promise<string | null> | null = null;

/** Renova o accessToken usando o cookie httpOnly pb_refresh emitido pelo Spring Boot. */
export async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await fetch("/api/v1/auth/refresh", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        setToken(null);
        return null;
      }
      const data = (await res.json()) as { accessToken: string };
      setToken(data.accessToken);
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export async function logoutSession(): Promise<void> {
  try {
    await fetch("/api/v1/auth/logout", {
      method: "POST",
      credentials: "include",
    });
  } finally {
    setToken(null);
  }
}

/** Como api(), mas devolve também os cabeçalhos da resposta (ex.: X-Backup-Integrity na importação). */
export async function apiWithHeaders<T>(path: string, init: RequestInit = {}, retry = true): Promise<{ data: T; headers: Headers }> {
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    ...((init.headers as Record<string, string>) ?? {}),
  };

  const res = await fetch(`/api/v1${path}`, {
    ...init,
    credentials: "include",
    headers,
  });

  // Renovação transparente via cookie httpOnly quando o accessToken expira (401)
  if (res.status === 401 && retry && !path.startsWith("/auth/")) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return apiWithHeaders<T>(path, init, false);
    }
    if (typeof window !== "undefined" && window.location.pathname !== "/login") {
      window.location.href = "/login";
    }
  }

  if (!res.ok) {
    const payload = await res.json().catch(() => null);
    const fallback = res.status === 429 ? "Muitas tentativas. Aguarde um pouco." : res.statusText || `Erro ${res.status}`;
    throw new ApiError(res.status, payload?.detail ?? payload?.message ?? fallback);
  }
  const data = res.status === 204 ? (undefined as T) : ((await res.json()) as T);
  return { data, headers: res.headers };
}

export async function api<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  return (await apiWithHeaders<T>(path, init, retry)).data;
}

export async function apiDownload(path: string, filename: string): Promise<void> {
  const execute = () =>
    fetch(`/api/v1${path}`, {
      credentials: "include",
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });

  let res = await execute();
  if (res.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) res = await execute();
  }
  if (!res.ok) {
    throw new ApiError(res.status, "Não foi possível exportar o arquivo.");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
