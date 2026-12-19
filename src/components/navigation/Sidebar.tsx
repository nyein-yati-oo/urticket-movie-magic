import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { 
  LayoutDashboard, 
  Users, 
  Film, 
  Newspaper,
  Calendar,
  User,
  Building,
  ScanLine,
  Tag,
  Landmark
} from "lucide-react";

interface SidebarProps {
  currentPage: string;
  onPageChange: (page: string) => void;
}

const menuItems = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "movies", label: "Movies", icon: Film },
  { id: "food", label: "Food", icon: Users },
  { id: "showtimes", label: "Showtimes", icon: Calendar },
  { id: "theaters", label: "Theaters", icon: Building },
  { id: "bookings", label: "Bookings", icon: Newspaper },
  { id: "checkin", label: "Check-in", icon: ScanLine },
  { id: "promos", label: "Promo codes", icon: Tag },
  { id: "bank", label: "Bank", icon: Landmark },
];

export const Sidebar = ({ currentPage, onPageChange }: SidebarProps) => {
  const { user } = useAuth();
  return (
    <div className="w-64 min-h-screen shrink-0 bg-secondary/30 glass-card border-r border-border/50">
      {/* Logo */}
      <div className="p-6 border-b border-border/50">
        <div className="flex items-center space-x-3">
          <img 
            src="/lovable-uploads/5a0d4dae-2a54-4827-8960-8fe4f889a56e.png" 
            alt="CELESTIX Logo" 
            className="w-8 h-8 object-contain"
          />
          <span className="text-xl font-bold gradient-text">CELESTIX</span>
        </div>
      </div>

      {/* User Profile */}
      <div className="p-6 border-b border-border/50">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-gradient-accent rounded-full flex items-center justify-center">
            <User className="w-5 h-5 text-background" />
          </div>
          <div>
            <p className="font-medium text-foreground">{user?.username ?? "Admin"}</p>
            <p className="text-sm text-muted-foreground">Administrator</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="p-4 space-y-2">
        {menuItems.map((item) => (
          <Button
            key={item.id}
            variant={currentPage === item.id ? "default" : "ghost"}
            className={cn(
              "w-full justify-start space-x-3 h-12",
              currentPage === item.id 
                ? "bg-gradient-accent text-background shadow-glow" 
                : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
            )}
            onClick={() => onPageChange(item.id)}
          >
            <item.icon className="w-5 h-5" />
            <span>{item.label}</span>
          </Button>
        ))}
      </nav>
    </div>
  );
};