import { type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import { LoginForm } from "@/components/auth/LoginForm";
import { Button } from "@/components/ui/button";

/** Shows the admin page only to admins; others get a login form or a message. */
export const RequireAdmin = ({ children }: { children: ReactNode }) => {
  const { loading, isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  if (loading) {
    return <div className="min-h-screen bg-gradient-primary flex items-center justify-center text-muted-foreground">Loading…</div>;
  }
  if (!isAuthenticated) {
    return <LoginForm onClose={() => navigate("/")} />;
  }
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-gradient-primary flex flex-col items-center justify-center gap-4 text-foreground">
        <p className="text-lg">This page is for admins only.</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => navigate("/")}>Back to home</Button>
          <Button onClick={logout}>Log in as a different user</Button>
        </div>
      </div>
    );
  }
  return <>{children}</>;
};
