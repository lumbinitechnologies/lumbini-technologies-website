import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

const AdminRoute = ({ children }) => {
  const location = useLocation();
  const { session, loading, isAdmin, adminLoading } = useAuth();

  if (loading || (session && adminLoading)) {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: "100vh",
          color: "#facc15",
          fontFamily: "'Share Tech Mono', monospace",
          fontSize: 13,
          letterSpacing: "0.08em",
        }}
      >
        Initializing dashboard...
      </div>
    );
  }

  if (!session) {
    const redirect = encodeURIComponent(`${location.pathname}${location.search || ""}`);
    return <Navigate to={`/Login?redirect=${redirect}`} replace />;
  }

  if (!isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

export default AdminRoute;
