import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ScannerRoute({ children }) {
  const { isAuthenticated, isScanner } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!isScanner) {
    return <Navigate to="/" replace />;
  }

  return children ?? <Outlet />;
}
