import { useState } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { Header } from "@/components/layout/Header";
import { HomePage } from "@/pages/HomePage";
import { DiscoverPage } from "@/pages/DiscoverPage";
import { BookingPage } from "@/pages/BookingPage";
import { AdminDashboard } from "@/pages/AdminDashboard";
import { MovieDetailsPage } from "@/pages/MovieDetailsPage";
import { ProfilePage } from "@/pages/ProfilePage";
import { FoodComboPage } from "@/pages/FoodComboPage";
import { ComingSoonPage } from "@/pages/ComingSoonPage";
import { EditProfilePage } from "@/pages/EditProfilePage";

const Index = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentPage, setCurrentPage] = useState("home");
  const [authMode, setAuthMode] = useState<"login" | "register" | "forgot">("login");
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [selectedMovieId, setSelectedMovieId] = useState<string | null>(null);

  // Handle page changes that require authentication
  const handlePageChange = (page: string, movieId?: string) => {
    if ((page === "booking" || page === "food") && !isAuthenticated) {
      setShowAuthModal(true);
      setCurrentPage(page);
      if (movieId) setSelectedMovieId(movieId);
      return;
    }
    setCurrentPage(page);
    if (movieId) setSelectedMovieId(movieId);
  };

  // Handle successful authentication
  const handleAuthSuccess = () => {
    setIsAuthenticated(true);
    setShowAuthModal(false);
  };

  // Show auth modal if needed
  if (showAuthModal && !isAuthenticated) {
    if (authMode === "register") {
      return <RegisterForm onSwitchToLogin={() => setAuthMode("login")} onSuccess={handleAuthSuccess} />;
    }
    if (authMode === "forgot") {
      return <ForgotPasswordForm onBack={() => setAuthMode("login")} />;
    }
    return (
      <LoginForm 
        onSwitchToRegister={() => setAuthMode("register")} 
        onForgotPassword={() => setAuthMode("forgot")} 
        onLogin={handleAuthSuccess}
        onClose={() => setShowAuthModal(false)}
      />
    );
  }

  const renderPage = () => {
    switch (currentPage) {
      case "discover":
        return <DiscoverPage onPageChange={handlePageChange} isAuthenticated={isAuthenticated} />;
      case "coming-soon":
        return <ComingSoonPage onPageChange={handlePageChange} isAuthenticated={isAuthenticated} />;
      case "booking":
        return <BookingPage movieId={selectedMovieId} />;
      case "details":
        return <MovieDetailsPage movieId={selectedMovieId} onPageChange={handlePageChange} />;
      case "profile":
        return <ProfilePage />;
      case "edit-profile":
        return <EditProfilePage />;
      case "food":
        return <FoodComboPage />;
      case "admin":
        return <AdminDashboard />;
      default:
        return <HomePage onPageChange={handlePageChange} isAuthenticated={isAuthenticated} />;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-cinema">
      <Header 
        currentPage={currentPage}
        onPageChange={handlePageChange}
        onAuthClick={() => setIsAuthenticated(false)}
        isAuthenticated={isAuthenticated}
      />
      {renderPage()}
    </div>
  );
};

export default Index;
