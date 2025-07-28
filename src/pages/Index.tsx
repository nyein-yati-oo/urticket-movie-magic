import { useState } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { Header } from "@/components/layout/Header";
import { HomePage } from "@/pages/HomePage";
import { DiscoverPage } from "@/pages/DiscoverPage";
import { BookingPage } from "@/pages/BookingPage";
import { AdminDashboard } from "@/pages/AdminDashboard";

const Index = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentPage, setCurrentPage] = useState("home");
  const [authMode, setAuthMode] = useState<"login" | "register" | "forgot">("login");

  if (!isAuthenticated) {
    if (authMode === "register") {
      return <RegisterForm onSwitchToLogin={() => setAuthMode("login")} />;
    }
    if (authMode === "forgot") {
      return <ForgotPasswordForm onBack={() => setAuthMode("login")} />;
    }
    return <LoginForm onSwitchToRegister={() => setAuthMode("register")} onForgotPassword={() => setAuthMode("forgot")} onLogin={() => setIsAuthenticated(true)} />;
  }

  const renderPage = () => {
    switch (currentPage) {
      case "discover":
        return <DiscoverPage />;
      case "booking":
        return <BookingPage />;
      case "dashboard":
        return <AdminDashboard />;
      default:
        return <HomePage onPageChange={setCurrentPage} />;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-cinema">
      <Header 
        currentPage={currentPage}
        onPageChange={setCurrentPage}
        onAuthClick={() => setIsAuthenticated(false)}
      />
      {renderPage()}
    </div>
  );
};

export default Index;
