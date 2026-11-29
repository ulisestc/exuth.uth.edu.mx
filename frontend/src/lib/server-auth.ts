import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api/v1';
const ACCESS_TOKEN_COOKIE = 'uth_access_token';
const REFRESH_TOKEN_COOKIE = 'uth_refresh_token';

/**
 * Resuelve un token JWT de acceso vigente desde las cookies del servidor.
 * Valida la sesion contra el backend y, si el access token expiro, intenta
 * renovarlo con el refresh token antes de considerar la sesion invalida.
 */
export async function getValidServerAccessToken(): Promise<string | null> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;

  if (!accessToken && !refreshToken) {
    return null;
  }

  if (accessToken) {
    try {
      const verifyRes = await fetch(`${API_BASE_URL}/auth/users/me/`, {
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (verifyRes.ok) {
        return accessToken;
      }
    } catch {
      return null;
    }
  }

  if (refreshToken) {
    try {
      const refreshRes = await fetch(`${API_BASE_URL}/auth/jwt/refresh/`, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh: refreshToken }),
      });
      if (refreshRes.ok) {
        const data = await refreshRes.json();
        if (typeof data?.access === 'string' && data.access.length > 0) {
          return data.access;
        }
      }
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Garantiza sesion autenticada en Server Components antes de consultar recursos protegidos.
 * Redirige a /login conservando la ruta destino si el visitante no tiene sesion valida.
 */
export async function requireServerAccessToken(redirectPath: string): Promise<string> {
  const token = await getValidServerAccessToken();
  if (!token) {
    redirect(`/login?redirect=${encodeURIComponent(redirectPath)}`);
  }
  return token;
}
