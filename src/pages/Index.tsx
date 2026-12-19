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
import { useAuth } from "@/hooks/use-auth";

const PAGES_NEEDING_LOGIN = ["booking", "food", "profile", "edit-profile", "admin"];

const Index = () => {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  // ?page=profile lets other pages (e.g. the ticket page) open a section directly.
  const [currentPage, setCurrentPage] = useState(() => new URLSearchParams(window.location.search).get("page") ?? "home");
  const [authMode, setAuthMode] = useState<"login" | "register" | "forgot">("login");
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [selectedMovieId, setSelectedMovieId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const handlePageChange = (page: string, movieId?: string) => {
    if (movieId) setSelectedMovieId(movieId);
    setCurrentPage(page);
    if (PAGES_NEEDING_LOGIN.includes(page) && !isAuthenticated) {
      setAuthMode("login");
      setShowAuthModal(true);
    }
  };

  const handleSearch = (q: string) => {
    setSearchQuery(q);
    if (q.trim()) setCurrentPage("discover");
  };

  if (loading) {
    return <div className="min-h-screen bg-gradient-cinema flex items-center justify-center text-muted-foreground">Loading…</div>;
  }

  if (showAuthModal && !isAuthenticated) {
    const close = () => {
      setShowAuthModal(false);
      if (PAGES_NEEDING_LOGIN.includes(currentPage)) setCurrentPage("home");
    };
    if (authMode === "register") {
      return <RegisterForm onSwitchToLogin={() => setAuthMode("login")} onSuccess={() => setShowAuthModal(false)} />;
    }
    if (authMode === "forgot") {
      return <ForgotPasswordForm onBack={() => setAuthMode("login")} />;
    }
    return (
      <LoginForm
        onSwitchToRegister={() => setAuthMode("register")}
        onForgotPassword={() => setAuthMode("forgot")}
        onLogin={() => setShowAuthModal(false)}
        onClose={close}
      />
    );
  }

  // A page that needs login was open when the user logged out.
  const page = PAGES_NEEDING_LOGIN.includes(currentPage) && !isAuthenticated ? "home"
    : currentPage === "admin" && !isAdmin ? "home"
    : currentPage;

  const renderPage = () => {
    switch (page) {
      case "discover":
        return <DiscoverPage onPageChange={handlePageChange} isAuthenticated={isAuthenticated} searchQuery={searchQuery} />;
      case "coming-soon":
        return <ComingSoonPage onPageChange={handlePageChange} isAuthenticated={isAuthenticated} />;
      case "booking":
        return <BookingPage movieId={selectedMovieId} onPageChange={handlePageChange} />;
      case "details":
        return <MovieDetailsPage movieId={selectedMovieId} onPageChange={handlePageChange} />;
      case "profile":
        return <ProfilePage onPageChange={handlePageChange} />;
      case "edit-profile":
        return <EditProfilePage onBack={() => handlePageChange("profile")} />;
      case "food":
        return <FoodComboPage />;
      case "admin":
        return <AdminDashboard />;
      default:
        return <HomePage onPageChange={handlePageChange} isAuthenticated={isAuthenticated} />;
    }
  };

  // The admin dashboard has its own full-screen layout.
  if (page === "admin") return renderPage();

  return (
    <div className="min-h-screen bg-gradient-cinema">
      <Header
        currentPage={page}
        onPageChange={handlePageChange}
        onAuthClick={() => { setAuthMode("login"); setShowAuthModal(true); }}
        onSearch={handleSearch}
      />
      {renderPage()}
    </div>
  );
};

export default Index;
