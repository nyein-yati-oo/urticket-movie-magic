import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, Plus, Edit, XCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { api, errorMessage, formatDate, formatTime, type Showtime } from "@/lib/api";
import { Empty, LoadError, Loading } from "@/components/QueryState";
import { ConfirmButton } from "@/components/admin/ConfirmButton";

const statusOf = (s: Showtime) =>
  s.status === "CANCELLED" ? { label: "Cancelled", cls: "bg-gray-500/20 text-gray-400 border-gray-500/30" }
    : s.seatsAvailable === 0 ? { label: "Sold Out", cls: "bg-red-500/20 text-red-400 border-red-500/30" }
      : { label: "Available", cls: "bg-green-500/20 text-green-400 border-green-500/30" };

export const ShowtimesTable = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");
  const [date, setDate] = useState("");

  const query = useQuery({
    queryKey: ["showtimes", "admin", date],
    queryFn: () => api.showtimes.list({ date: date || undefined, includeCancelled: true }),
  });

  const cancel = useMutation({
    mutationFn: (id: number) => api.showtimes.cancel(id),
    onSuccess: () => {
      toast({ title: "Showtime cancelled" });
      queryClient.invalidateQueries({ queryKey: ["showtimes"] });
    },
    onError: (e) => toast({ title: "Couldn't cancel", description: errorMessage(e), variant: "destructive" }),
  });

  const filtered = (query.data ?? []).filter((s) =>
    `${s.movieTitle} ${s.theaterName}`.toLowerCase().includes(searchTerm.toLowerCase()));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Showtimes</h1>
        <Button className="bg-gradient-accent hover:shadow-glow transition-all duration-300" onClick={() => navigate("/add-showtime")}>
          <Plus className="w-4 h-4 mr-2" />
          New Showtime
        </Button>
      </div>

      <Card className="glass-card p-4">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
            <Input
              aria-label="Search showtimes"
              placeholder="Search by movie or theater..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 bg-secondary/50 border-border/50"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="showtime-date" className="text-sm text-muted-foreground">Date</label>
            <Input id="showtime-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44 bg-secondary/50 border-border/50" />
            {date && <Button variant="ghost" size="sm" onClick={() => setDate("")}>Next 14 days</Button>}
          </div>
        </div>
      </Card>

      <Card className="glass-card">
        {query.isLoading ? <Loading /> :
          query.isError ? <LoadError error={query.error} onRetry={() => query.refetch()} /> :
          filtered.length === 0 ? <Empty text={date ? "No showtimes on this date." : "No showtimes in the next 14 days."} /> : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border/50">
                    <th className="text-left p-4 text-muted-foreground font-medium">Movie</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Theater</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Date</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Time</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Format</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Seats Available</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Status</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((s) => {
                    const st = statusOf(s);
                    return (
                      <tr key={s.id} className="border-b border-border/30 hover:bg-secondary/30 transition-colors">
                        <td className="p-4 font-medium text-foreground">{s.movieTitle}</td>
                        <td className="p-4 text-muted-foreground">{s.theaterName}</td>
                        <td className="p-4 text-muted-foreground">{formatDate(s.startsAt)}</td>
                        <td className="p-4 text-muted-foreground">{formatTime(s.startsAt)}</td>
                        <td className="p-4 text-muted-foreground">{s.format}</td>
                        <td className="p-4 text-foreground">{s.seatsAvailable} / {s.capacity}</td>
                        <td className="p-4"><Badge className={`${st.cls} border`}>{st.label}</Badge></td>
                        <td className="p-4">
                          {s.status === "SCHEDULED" && (
                            <div className="flex items-center space-x-2">
                              <Button variant="ghost" size="icon" aria-label="Edit showtime" className="text-muted-foreground hover:text-foreground" onClick={() => navigate(`/edit-showtime/${s.id}`)}>
                                <Edit className="w-4 h-4" />
                              </Button>
                              <ConfirmButton
                                title="Cancel this showtime?"
                                description={`${s.movieTitle} in ${s.theaterName} on ${formatDate(s.startsAt)} at ${formatTime(s.startsAt)} will no longer be bookable. Existing bookings stay in the system.`}
                                confirmLabel="Cancel showtime"
                                onConfirm={() => cancel.mutate(s.id)}
                                trigger={
                                  <Button variant="ghost" size="icon" aria-label="Cancel showtime" className="text-muted-foreground hover:text-destructive">
                                    <XCircle className="w-4 h-4" />
                                  </Button>
                                }
                              />
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
      </Card>
    </div>
  );
};
