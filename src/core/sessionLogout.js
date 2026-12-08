import { clearAccessToken } from "./tokenStorage";
import { clearUser } from "../store/userSlice";

/** Persists across hard redirects (401 → window.location) where router state is lost. */
export const AUTH_EXIT_KEY = "rms_auth_exit";

/**
 * Client-only logout (manual / idle): drop RMS + HRMS handoff refs and send user to unauthorized.
 * Does not call the server / revoke tokens.
 * @param {"manual"|"idle"|"session"} reason
 */
export function logoutToUnauthorized(dispatch, navigate, reason = "manual") {
  clearAccessToken();
  sessionStorage.removeItem("hrms_access_token");
  sessionStorage.removeItem("hrms_refresh_token");
  try {
    sessionStorage.setItem(AUTH_EXIT_KEY, reason);
  } catch {
    /* ignore */
  }
  dispatch(clearUser());
  navigate("/unauthorized", {
    replace: true,
    state: reason === "idle" || reason === "session"
      ? { sessionTimedOut: true }
      : { loggedOut: true },
  });
}

/** Idle window before automatic client logout while the RMS tab stays open (15 minutes). */
export const IDLE_LOGOUT_MS = 15 * 60 * 1000;
