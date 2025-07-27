import { useState } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { AdminDashboard } from "@/pages/AdminDashboard";

const Index = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  if (!isAuthenticated) {
    return <LoginForm />;
  }

  return <AdminDashboard />;
};

export default Index;
