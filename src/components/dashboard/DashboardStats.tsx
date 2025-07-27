import { Card } from "@/components/ui/card";
import { Users, Film, Calendar, ShoppingCart } from "lucide-react";

const stats = [
  {
    label: "TOTAL USERS",
    value: "12.25k",
    icon: Users,
    color: "bg-blue-500",
  },
  {
    label: "TOTAL CINEMAS",
    value: "123",
    icon: Film,
    color: "bg-purple-500",
  },
  {
    label: "TOTAL MOVIES",
    value: "2.41k",
    icon: Calendar,
    color: "bg-pink-500",
  },
  {
    label: "TOTAL RESERVATION",
    value: "2.48k",
    icon: ShoppingCart,
    color: "bg-orange-500",
  },
];

export const DashboardStats = () => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
      {stats.map((stat, index) => (
        <Card key={index} className="glass-card p-6 hover:shadow-glow transition-all duration-300">
          <div className="flex items-center space-x-4">
            <div className={`w-12 h-12 rounded-full ${stat.color} flex items-center justify-center`}>
              <stat.icon className="w-6 h-6 text-white" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{stat.value}</p>
              <p className="text-sm text-muted-foreground uppercase tracking-wider">{stat.label}</p>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
};