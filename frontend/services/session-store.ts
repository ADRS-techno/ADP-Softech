import { fetchCurrentUser, logoutRequest } from "@/services/auth.service";
import type { ApiUser } from "@/types/api";

type SessionState = { user: ApiUser | null; isVerifying: boolean };

const initialState: SessionState = { user: null, isVerifying: true };
let state = initialState;
let pending: Promise<void> | null = null;
// Bumped on login and logout so an older /auth/me response cannot overwrite them.
let version = 0;
const listeners = new Set<() => void>();

function setState(next: SessionState) {
  state = next;
  listeners.forEach((listener) => listener());
}

export const getSessionState = () => state;
export const getServerSessionState = () => initialState;

export function subscribeToSession(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function refreshSession(): Promise<void> {
  if (pending) return pending;

  // Remove the token that earlier versions kept in localStorage.
  window.localStorage.removeItem("adp_softech_auth_session");

  const startedAt = version;
  pending = fetchCurrentUser()
    .then((user) => {
      if (startedAt === version) setState({ user, isVerifying: false });
    })
    .catch(() => {
      if (startedAt === version) setState({ user: null, isVerifying: false });
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}

export function startSession(user: ApiUser) {
  version += 1;
  setState({ user, isVerifying: false });
}

export async function clearSession(): Promise<void> {
  version += 1;
  try {
    await logoutRequest();
  } catch (error) {
    console.error("Logout request failed", error);
  }
  setState({ user: null, isVerifying: false });
}
