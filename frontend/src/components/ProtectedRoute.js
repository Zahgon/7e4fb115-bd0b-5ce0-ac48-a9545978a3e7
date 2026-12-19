import { Navigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Loader2 } from "lucide-react";
import { isCoordUser } from "@/lib/constants";

export default function ProtectedRoute({ children, coordOnly }) {
  const { user } = useAuth();
  if (user === undefined)
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#15407A]">
        <Loader2 className="h-8 w-8 animate-spin text-[#E5A93C]" />
      </div>
    );
  if (!user) return <Navigate to="/login" replace />;
  if (coordOnly && !isCoordUser(user)) return <Navigate to="/" replace />;
  return children;
}
