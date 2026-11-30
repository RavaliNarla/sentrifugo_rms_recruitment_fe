import React from "react";
import { useLocation } from "react-router-dom";

const Unauthorized = () => {
  const location = useLocation();
  const loggedOut = Boolean(location.state?.loggedOut);
  const detail = location.state?.message;
  return (
    <div className="text-center mt-5">
      <h3>{loggedOut ? "Logged out" : "Not authorized"}</h3>
      <p className="text-muted">
        {detail || "Open Recruitment from the HRMS portal while you are signed in there."}
      </p>
    </div>
  );
};

export default Unauthorized;
