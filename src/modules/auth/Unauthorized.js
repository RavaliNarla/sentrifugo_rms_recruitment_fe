import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { AUTH_EXIT_KEY } from "../../core/sessionLogout";

const CLOSE_AFTER_SECONDS = 3;

const Unauthorized = () => {
  const location = useLocation();
  const [exitReason, setExitReason] = useState(() => {
    if (location.state?.sessionTimedOut) return "session";
    if (location.state?.loggedOut) return "manual";
    try {
      return sessionStorage.getItem(AUTH_EXIT_KEY) || null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(AUTH_EXIT_KEY);
      if (stored) {
        setExitReason(stored);
        sessionStorage.removeItem(AUTH_EXIT_KEY);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const sessionTimedOut = exitReason === "idle" || exitReason === "session" || Boolean(location.state?.sessionTimedOut);
  const loggedOut = !sessionTimedOut && (exitReason === "manual" || Boolean(location.state?.loggedOut));
  const detail = location.state?.message;

  const title = sessionTimedOut ? "Session timed out" : loggedOut ? "Logged out" : "Not authorized";
  const body = detail
    || (sessionTimedOut
      ? "Your RMS session ended after a period of inactivity. Open Recruitment from the HRMS portal while you are signed in there."
      : "Open Recruitment from the HRMS portal while you are signed in there.");

  const [secondsLeft, setSecondsLeft] = useState(CLOSE_AFTER_SECONDS);
  const shouldAutoClose = sessionTimedOut || loggedOut;

  useEffect(() => {
    if (!shouldAutoClose) return undefined;

    setSecondsLeft(CLOSE_AFTER_SECONDS);
    const startedAt = Date.now();
    const tick = window.setInterval(() => {
      const remaining = Math.max(
        0,
        CLOSE_AFTER_SECONDS - Math.floor((Date.now() - startedAt) / 1000),
      );
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        window.clearInterval(tick);
        window.close();
      }
    }, 250);

    return () => window.clearInterval(tick);
  }, [shouldAutoClose]);

  return (
    <div className="text-center mt-5">
      <h3>{title}</h3>
      <p className="text-muted">{body}</p>
      {shouldAutoClose && (
        <p className="text-muted mt-3 mb-0">
          This tab will close in {secondsLeft} second{secondsLeft === 1 ? "" : "s"}…
        </p>
      )}
    </div>
  );
};

export default Unauthorized;
