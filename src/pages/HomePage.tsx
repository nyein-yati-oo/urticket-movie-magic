import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { MovieCard, trailerLink } from "@/components/movies/MovieCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Play, Calendar, Clock } from "lucide-react";
import { api, formatDate, formatTime, type Showtime } from "@/lib/api";
import { Empty, LoadError, Loading } from "@/components/QueryState";

interface HomePageProps {
  onPageChange: (page: string, movieId?: string) => void;
  isAuthenticated?: boolean;
}

export const HomePage = ({ onPageChange }: HomePageProps) => {
  const moviesQuery = useQuery({
    queryKey: ["movies", "NOW_SHOWING"],
    queryFn: () => api.movies.list({ status: "NOW_SHOWING" }),
  });
  const showtimesQuery = useQuery({
    queryKey: ["showtimes", "upcoming"],
    queryFn: () => api.showtimes.list(),
  });

  const movies = moviesQuery.data ?? [];
  // Feature a movie people can actually book: one with upcoming showtimes, preferably with a description.
  const withShowtimes = new Set((showtimesQuery.data ?? []).map((s) => s.movieId));
  const bookable = movies.filter((m) => withShowtimes.has(m.id));
  const featured = bookable.find((m) => m.description) ?? bookable[0] ?? movies.find((m) => m.description) ?? movies[0];

  // Next day that has showtimes, grouped by theater + movie.
  const schedules = useMemo(() => {
    const all = showtimesQuery.data ?? [];
    if (all.length === 0) return { day: null as string | null, rows: [] as { key: string; theater: string; movie: string; movieId: number; times: Showtime[] }[] };
    const day = all[0].startsAt.slice(0, 10);
    const groups = new Map<string, { key: string; theater: string; movie: string; movieId: number; times: Showtime[] }>();
    all.filter((s) => s.startsAt.startsWith(day)).forEach((s) => {
      const key = `${s.theaterId}-${s.movieId}`;
      if (!groups.has(key)) groups.set(key, { key, theater: s.theaterName, movie: s.movieTitle, movieId: s.movieId, times: [] });
      groups.get(key)!.times.push(s);
    });
    return { day, rows: [...groups.values()] };
  }, [showtimesQuery.data]);

  return (
    <div className="min-h-screen bg-gradient-cinema">
      {/* Hero Section */}
      <section className="relative h-[70vh] overflow-hidden">
        <div className="absolute inset-0">
          {featured?.posterUrl ? (
            <img src={featured.posterUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-primary/30 via-background to-background" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/50 to-transparent" />
        </div>

        <div className="relative z-10 container mx-auto px-4 h-full flex items-center">
          {moviesQuery.isLoading || showtimesQuery.isLoading ? (
            <Loading />
          ) : featured ? (
            <div className="max-w-2xl space-y-6">
              <div className="space-y-2">
                {featured.genre && (
                  <div className="flex items-center space-x-2">
                    {featured.genre.split(",").map((g) => (
                      <Badge key={g} variant="secondary">{g.trim()}</Badge>
                    ))}
                  </div>
                )}
                <h1 className="text-5xl font-bold text-foreground">{featured.title}</h1>
              </div>

              {featured.description && (
                <p className="text-lg text-muted-foreground max-w-xl">{featured.description}</p>
              )}

              <div className="flex items-center space-x-6 text-sm text-muted-foreground">
                <div className="flex items-center space-x-2">
                  <Clock className="w-4 h-4" />
                  <span>{Math.floor(featured.durationMinutes / 60)}h {featured.durationMinutes % 60}m</span>
                </div>
                <div className="flex items-center space-x-2">
                  <Calendar className="w-4 h-4" />
                  <span>{formatDate(featured.releaseDate)}</span>
                </div>
              </div>

              <div className="flex items-center space-x-4">
                <Button
                  size="lg"
                  className="bg-gradient-accent hover:shadow-glow"
                  onClick={() => window.open(trailerLink(featured), "_blank", "noopener")}
                >
                  <Play className="w-5 h-5 mr-2" />
                  🎬 Watch Trailer
                </Button>
                <Button size="lg" variant="outline" onClick={() => onPageChange("booking", String(featured.id))}>
                  Book Tickets
                </Button>
              </div>
            </div>
          ) : (
            <h1 className="text-4xl font-bold text-foreground">No movies are showing right now</h1>
          )}
        </div>
      </section>

      <div className="container mx-auto px-4 py-12 space-y-12">
        {/* Movies Section */}
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold text-foreground">Movies</h2>
            <div className="flex space-x-2">
              <Button className="bg-primary">Now Playing</Button>
              <Button variant="ghost" onClick={() => onPageChange("coming-soon")}>Coming Soon</Button>
            </div>
          </div>

          {moviesQuery.isLoading ? <Loading /> :
            moviesQuery.isError ? <LoadError error={moviesQuery.error} onRetry={() => moviesQuery.refetch()} /> :
            movies.length === 0 ? <Empty text="No movies are showing right now." /> : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {movies.map((movie) => (
                  <MovieCard
                    key={movie.id}
                    movie={movie}
                    onBookTicket={(id) => onPageChange("booking", id)}
                    onViewDetails={(id) => onPageChange("details", id)}
                  />
                ))}
              </div>
            )}
        </section>

        {/* Showtimes Section */}
        <section className="space-y-6">
          <h2 className="text-2xl font-bold text-foreground">
            Showtime Schedules{schedules.day ? ` · ${formatDate(schedules.day)}` : ""}
          </h2>
          {showtimesQuery.isLoading ? <Loading /> :
            showtimesQuery.isError ? <LoadError error={showtimesQuery.error} onRetry={() => showtimesQuery.refetch()} /> :
            schedules.rows.length === 0 ? <Empty text="No upcoming showtimes." /> : (
              <div className="space-y-4">
                {schedules.rows.map((row) => (
                  <div key={row.key} className="bg-card/50 border border-border/50 rounded-lg p-4">
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                      <div>
                        <h3 className="font-semibold text-foreground">{row.theater}</h3>
                        <p className="text-sm text-muted-foreground">{row.movie}</p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {row.times.map((s) => (
                          <Button key={s.id} variant="outline" size="sm" onClick={() => onPageChange("booking", String(row.movieId))}>
                            {formatTime(s.startsAt)}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
        </section>
      </div>
    </div>
  );
};
