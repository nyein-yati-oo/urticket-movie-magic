import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Users, Film, Building, ShoppingCart, Ticket, Wallet } from "lucide-react";
import { api, formatKs } from "@/lib/api";
import { LoadError, Loading } from "@/components/QueryState";
import { DashboardCharts } from "@/components/dashboard/DashboardCharts";

export const DashboardStats = () => {
  const query = useQuery({ queryKey: ["admin", "stats"], queryFn: api.admin.stats, refetchInterval: 30000 });

  if (query.isLoading) return <Loading />;
  if (query.isError || !query.data) return <LoadError error={query.error} onRetry={() => query.refetch()} />;
  const s = query.data;

  const stats = [
    { label: "TOTAL USERS", value: s.totalUsers.toLocaleString(), icon: Users, color: "bg-blue-500" },
    { label: "TOTAL CINEMAS", value: s.totalTheaters.toLocaleString(), icon: Building, color: "bg-purple-500" },
    { label: "TOTAL MOVIES", value: s.totalMovies.toLocaleString(), icon: Film, color: "bg-pink-500" },
    { label: "RESERVATIONS", value: s.confirmedBookings.toLocaleString(), icon: ShoppingCart, color: "bg-orange-500" },
    { label: "TICKETS SOLD", value: s.ticketsSold.toLocaleString(), icon: Ticket, color: "bg-green-500" },
    { label: "REVENUE", value: formatKs(s.totalRevenue), icon: Wallet, color: "bg-teal-500" },
  ];

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
        {stats.map((stat) => (
          <Card key={stat.label} className="glass-card p-6 hover:shadow-glow transition-all duration-300">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground uppercase tracking-wider mb-1">{stat.label}</p>
                <p className="text-3xl font-bold text-foreground">{stat.value}</p>
              </div>
              <div className={`w-14 h-14 rounded-full ${stat.color} flex items-center justify-center`}>
                <stat.icon className="w-7 h-7 text-white" />
              </div>
            </div>
          </Card>
        ))}
      </div>
      <DashboardCharts stats={s} />
    </>
  );
};
