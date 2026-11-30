import { clearAccessToken } from "./tokenStorage";
import { clearUser } from "../store/userSlice";

/**
 * Client-only logout (manual / idle): drop RMS + HRMS handoff refs and send user to unauthorized.
 * Does not call the server / revoke tokens. Page shows "Logged out" via location state.
 */
export function logoutToUnauthorized(dispatch, navigate) {
  clearAccessToken();
  sessionStorage.removeItem("hrms_access_token");
  sessionStorage.removeItem("hrms_refresh_token");
  dispatch(clearUser());
  navigate("/unauthorized", { replace: true, state: { loggedOut: true } });
}

/** Idle window before automatic client logout while the RMS tab stays open. */
export const IDLE_LOGOUT_MS = 15 * 60 * 1000;
