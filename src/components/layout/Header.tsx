import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Search,
  User,
  Menu,
  LogOut,
  Shield,
  Ticket,
  Landmark,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/use-auth";

interface HeaderProps {
  currentPage: string;
  onPageChange: (page: string, movieId?: string) => void;
  onAuthClick: () => void;
  onSearch?: (query: string) => void;
}

export const Header = ({ currentPage, onPageChange, onAuthClick, onSearch }: HeaderProps) => {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");

  const navItems = [
    { id: "home", label: "HOME" },
    { id: "discover", label: "DISCOVER" },
    { id: "coming-soon", label: "COMING SOON" },
    { id: "profile", label: "PROFILE", requiresAuth: true },
    { id: "food", label: "FOOD", requiresAuth: true },
    ...(isAdmin ? [{ id: "admin", label: "ADMIN" }] : [])
  ];

  return (
    <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        {/* Logo */}
        <div className="flex items-center space-x-3">
          <img 
            src="/lovable-uploads/5a0d4dae-2a54-4827-8960-8fe4f889a56e.png" 
            alt="CELESTIX Logo" 
            className="w-10 h-10 object-contain"
          />
          <span className="text-xl font-bold gradient-text">CELESTIX</span>
        </div>

        {/* Navigation */}
        <nav className="hidden md:flex items-center space-x-8">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => onPageChange(item.id)}
              className={`text-sm font-medium transition-colors ${
                currentPage === item.id
                  ? "text-primary border-b-2 border-primary pb-4"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Search Bar */}
        <div className="hidden lg:flex items-center space-x-4">
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
            <Input
              type="text"
              placeholder="Search movies..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") onSearch?.(searchQuery); }}
              className="pl-10 bg-secondary/50 border-border/50"
            />
          </div>
        </div>

        {/* User Actions */}
        <div className="flex items-center space-x-4">
          {isAuthenticated ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Account menu" className="w-8 h-8 rounded-full bg-gradient-accent">
                  <User className="w-4 h-4 text-background" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <p className="font-medium">{user?.username}</p>
                  <p className="text-xs text-muted-foreground font-normal">{user?.email}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => onPageChange("profile")}>
                  <Ticket className="w-4 h-4 mr-2" /> My bookings
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onPageChange("edit-profile")}>
                  <User className="w-4 h-4 mr-2" /> Edit profile
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => window.open("/bank", "_blank", "noopener")}>
                  <Landmark className="w-4 h-4 mr-2" /> UrBank (test bank)
                </DropdownMenuItem>
                {isAdmin && (
                  <DropdownMenuItem onClick={() => onPageChange("admin")}>
                    <Shield className="w-4 h-4 mr-2" /> Admin dashboard
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => { logout(); onPageChange("home"); }}>
                  <LogOut className="w-4 h-4 mr-2" /> Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button onClick={onAuthClick} className="bg-gradient-accent text-background hover:opacity-90">
              SIGN IN
            </Button>
          )}

          {/* Mobile Menu */}
          <Button variant="ghost" size="icon" className="md:hidden">
            <Menu className="w-5 h-5" />
          </Button>
        </div>
      </div>
    </header>
  );
};