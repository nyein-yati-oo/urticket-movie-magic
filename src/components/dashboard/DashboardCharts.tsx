import { Card } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip } from "recharts";
import { formatKs, type DashboardStats } from "@/lib/api";

/** Revenue for the last 7 days (missing days shown as 0) and the best-selling movies. */
export const DashboardCharts = ({ stats }: { stats: DashboardStats }) => {
  const byDay = new Map(stats.last7Days.map((d) => [d.day, d]));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const hit = byDay.get(key);
    return {
      name: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      revenue: Number(hit?.revenue ?? 0),
      bookings: hit?.bookings ?? 0,
    };
  });
  const top = stats.topMovies.map((m) => ({ name: m.title, tickets: m.tickets, revenue: Number(m.revenue) }));

  const tooltipStyle = {
    backgroundColor: "hsl(var(--card))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 8,
    color: "hsl(var(--foreground))",
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
      <Card className="glass-card p-6">
        <h3 className="text-lg font-semibold text-foreground">Revenue, last 7 days</h3>
        <p className="text-sm text-muted-foreground mb-4">Confirmed bookings only</p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={days}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [formatKs(v), "Revenue"]} cursor={{ fill: "hsl(var(--secondary))", opacity: 0.3 }} />
              <Bar dataKey="revenue" fill="#10B981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="glass-card p-6">
        <h3 className="text-lg font-semibold text-foreground">Top movies</h3>
        <p className="text-sm text-muted-foreground mb-4">Tickets sold</p>
        {top.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-muted-foreground">No tickets sold yet</div>
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={top} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={12} allowDecimals={false} />
                <YAxis type="category" dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} width={110} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number, _n, p) => [`${v} tickets · ${formatKs(p.payload.revenue)}`, ""]} cursor={{ fill: "hsl(var(--secondary))", opacity: 0.3 }} />
                <Bar dataKey="tickets" fill="#3B82F6" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  );
};
