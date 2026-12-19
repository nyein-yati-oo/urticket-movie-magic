import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, Plus, Edit, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { api, errorMessage, formatDate, movieStatusLabel, posterFallback, type MovieStatus } from "@/lib/api";
import { Empty, LoadError, Loading } from "@/components/QueryState";
import { ConfirmButton } from "@/components/admin/ConfirmButton";

const statusStyle: Record<MovieStatus, string> = {
  NOW_SHOWING: "bg-green-500/20 text-green-400 border-green-500/30",
  COMING_SOON: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
  ENDED: "bg-gray-500/20 text-gray-400 border-gray-500/30",
};

const StarRating = ({ rating }: { rating: number | null }) => (
  <div className="flex space-x-1" aria-label={rating == null ? "No rating" : `${rating} out of 5`}>
    {[1, 2, 3, 4, 5].map((star) => (
      <span key={star} aria-hidden className={`text-lg ${rating != null && star <= Math.round(rating) ? "text-yellow-400" : "text-gray-600"}`}>★</span>
    ))}
  </div>
);

const PAGE_SIZE = 12;

export const MoviesTable = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");
  const [status, setStatus] = useState<MovieStatus | "">("");
  const [page, setPage] = useState(0);

  const query = useQuery({ queryKey: ["movies", "all"], queryFn: () => api.movies.list() });

  const remove = useMutation({
    mutationFn: (id: number) => api.movies.remove(id),
    onSuccess: () => {
      toast({ title: "Movie deleted" });
      queryClient.invalidateQueries({ queryKey: ["movies"] });
      queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (e) => toast({
      title: "Couldn't delete movie",
      description: errorMessage(e).includes("conflicts") ? "It already has showtimes. Edit it and set the status to Ended instead." : errorMessage(e),
      variant: "destructive",
    }),
  });

  const filtered = (query.data ?? []).filter((m) =>
    m.title.toLowerCase().includes(searchTerm.toLowerCase()) && (!status || m.status === status));
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, totalPages - 1);
  const rows = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Movies</h1>
        <Button className="bg-gradient-accent hover:shadow-glow transition-all duration-300" onClick={() => navigate("/add-movie")}>
          <Plus className="w-4 h-4 mr-2" />
          New Movie
        </Button>
      </div>

      <Card className="glass-card p-4">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
            <Input
              aria-label="Search movies"
              placeholder="Search Movie..."
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setPage(0); }}
              className="pl-10 bg-secondary/50 border-border/50"
            />
          </div>
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => { setStatus(e.target.value as MovieStatus | ""); setPage(0); }}
            className="h-10 rounded-md border border-border/50 bg-secondary/50 px-3 text-sm text-foreground"
          >
            <option value="">All statuses</option>
            <option value="NOW_SHOWING">Now Showing</option>
            <option value="COMING_SOON">Coming Soon</option>
            <option value="ENDED">Ended</option>
          </select>
        </div>
      </Card>

      <Card className="glass-card">
        {query.isLoading ? <Loading /> :
          query.isError ? <LoadError error={query.error} onRetry={() => query.refetch()} /> :
          rows.length === 0 ? <Empty text="No movies found." /> : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border/50">
                    <th className="text-left p-4 text-muted-foreground font-medium">Title</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Duration</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Release Date</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Rating</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Status</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((movie) => (
                    <tr key={movie.id} className="border-b border-border/30 hover:bg-secondary/30 transition-colors">
                      <td className="p-4">
                        <div className="flex items-center space-x-3">
                          <div className="w-12 h-12 bg-secondary rounded-lg flex items-center justify-center text-2xl overflow-hidden">
                            {movie.posterUrl ? <img src={movie.posterUrl} alt="" className="w-full h-full object-cover" /> : posterFallback(movie.title)}
                          </div>
                          <span className="font-medium text-foreground">{movie.title}</span>
                        </div>
                      </td>
                      <td className="p-4 text-muted-foreground">{movie.durationMinutes} minutes</td>
                      <td className="p-4 text-muted-foreground">{formatDate(movie.releaseDate)}</td>
                      <td className="p-4"><StarRating rating={movie.rating} /></td>
                      <td className="p-4">
                        <Badge className={`${statusStyle[movie.status]} border`}>{movieStatusLabel[movie.status]}</Badge>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center space-x-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Edit ${movie.title}`}
                            className="text-muted-foreground hover:text-foreground"
                            onClick={() => navigate(`/edit-movie/${movie.id}`)}
                          >
                            <Edit className="w-4 h-4" />
                          </Button>
                          <ConfirmButton
                            title={`Delete ${movie.title}?`}
                            description="This permanently removes the movie. Movies that already have showtimes can't be deleted; set them to Ended instead."
                            confirmLabel="Delete"
                            onConfirm={() => remove.mutate(movie.id)}
                            trigger={
                              <Button variant="ghost" size="icon" aria-label={`Delete ${movie.title}`} className="text-muted-foreground hover:text-destructive">
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            }
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

        <div className="flex items-center justify-between p-4 border-t border-border/50">
          <div className="text-sm text-muted-foreground">
            {filtered.length === 0 ? "0 movies" :
              `${current * PAGE_SIZE + 1}–${Math.min((current + 1) * PAGE_SIZE, filtered.length)} of ${filtered.length}`}
          </div>
          <div className="flex items-center space-x-2">
            <Button variant="ghost" size="icon" aria-label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)}>←</Button>
            <Button variant="ghost" size="icon" aria-label="Next page" disabled={current >= totalPages - 1} onClick={() => setPage(current + 1)}>→</Button>
          </div>
        </div>
      </Card>
    </div>
  );
};
