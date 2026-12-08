import React, { useEffect, useRef } from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import Footer from "./Footer";
import { IDLE_LOGOUT_MS, logoutToUnauthorized } from "../core/sessionLogout";

const ACTIVITY_EVENTS = [
  "mousemove",
  "mousedown",
  "mouseup",
  "mouseover",
  "keydown",
  "keyup",
  "scroll",
  "wheel",
  "touchstart",
  "touchmove",
  "click",
];

/**
 * Authenticated shell. Also runs a client-only idle timer: 15 minutes with no
 * pointer/keyboard/scroll activity (while this tab stays open) → same as Logout.
 * Closing the tab cancels the timer; reopening later with stored tokens is fine.
 */
const Layout = ({ children }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const timerRef = useRef(null);

  useEffect(() => {
    const arm = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        logoutToUnauthorized(dispatch, navigate, "idle");
      }, IDLE_LOGOUT_MS);
    };

    arm();
    ACTIVITY_EVENTS.forEach((evt) => window.addEventListener(evt, arm, { passive: true }));
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      ACTIVITY_EVENTS.forEach((evt) => window.removeEventListener(evt, arm));
    };
  }, [dispatch, navigate]);

  return (
    <div>
      <Sidebar />
      <div className="page-content">
        <Topbar />
        <div className="page-content-body">{children}</div>
        <Footer />
      </div>
    </div>
  );
};

export default Layout;
