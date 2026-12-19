import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import { Sidebar } from "@/components/navigation/Sidebar";
import { DashboardStats } from "@/components/dashboard/DashboardStats";
import { MoviesTable } from "@/components/movies/MoviesTable";
import { FoodTable } from "@/components/admin/FoodTable";
import { ShowtimesTable } from "@/components/admin/ShowtimesTable";
import { TheatersTable } from "@/components/admin/TheatersTable";
import { BookingsTable } from "@/components/admin/BookingsTable";
import { PromosTable } from "@/components/admin/PromosTable";
import { BankTable } from "@/components/admin/BankTable";
import { CheckInScanner } from "@/components/admin/CheckInScanner";
import { SWAGGER_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Plus, LogOut, Home, BookOpen } from "lucide-react";

export const AdminDashboard = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, logout } = useAuth();
  const [currentPage, setPage] = useState(searchParams.get("tab") ?? "dashboard");
  const setCurrentPage = (tab: string) => {
    setPage(tab);
    if (window.location.pathname === "/admin") setSearchParams(tab === "dashboard" ? {} : { tab }, { replace: true });
  };

  const renderContent = () => {
    switch (currentPage) {
      case "movies":
        return <MoviesTable />;
      case "food":
        return <FoodTable />;
      case "showtimes":
        return <ShowtimesTable />;
      case "theaters":
        return <TheatersTable />;
      case "bookings":
        return <BookingsTable />;
      case "checkin":
        return <CheckInScanner />;
      case "promos":
        return <PromosTable />;
      case "bank":
        return <BankTable />;
      case "dashboard":
      default:
        return (
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-bold text-foreground mb-2">Hi {user?.username}, welcome back</h1>
              <Button
                onClick={() => navigate("/add-admin")}
                className="bg-gradient-accent text-background hover:opacity-90"
              >
                <Plus className="w-4 h-4 mr-2" />
                Add New Admin
              </Button>
            </div>
            <DashboardStats />
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen bg-gradient-primary">
      <div className="flex">
        <Sidebar currentPage={currentPage} onPageChange={setCurrentPage} />
        
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Bar */}
          <header className="h-16 border-b border-border/50 bg-secondary/20 backdrop-blur-xl flex items-center justify-between px-6">
            <span className="text-sm text-muted-foreground">Signed in as {user?.email}</span>
            <div className="flex items-center space-x-2">
              <Button variant="ghost" asChild>
                <a href={SWAGGER_URL} target="_blank" rel="noopener noreferrer"><BookOpen className="w-4 h-4 mr-2" /> API docs</a>
              </Button>
              <Button variant="ghost" onClick={() => navigate("/")}>
                <Home className="w-4 h-4 mr-2" /> Customer site
              </Button>
              <Button variant="ghost" onClick={() => { logout(); navigate("/"); }}>
                <LogOut className="w-4 h-4 mr-2" /> Log out
              </Button>
            </div>
          </header>

          {/* Main Content */}
          <main className="flex-1 p-6 overflow-auto">
            {renderContent()}
          </main>
        </div>
      </div>
    </div>
  );
};