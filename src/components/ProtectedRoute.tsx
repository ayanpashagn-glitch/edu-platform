import { Navigate } from "react-router-dom";
import { useAuth, type AppRole } from "@/hooks/useAuth";
import { Loader2 } from "lucide-react";

export const ProtectedRoute = ({ children, role }: { children: React.ReactNode; role?: AppRole }) => {
  const { user, role: userRole, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace />;
  if (role && userRole !== role) return <Navigate to={userRole === "teacher" ? "/teacher" : "/dashboard"} replace />;
  return <>{children}</>;
};
