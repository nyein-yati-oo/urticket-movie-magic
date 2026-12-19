import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Clock, Star, Calendar, Play } from "lucide-react";
import { MoviePoster, trailerLink } from "@/components/movies/MovieCard";
import { api, displayRating, formatDate, movieStatusLabel } from "@/lib/api";
import { ReviewsSection } from "@/components/movies/ReviewsSection";
import { LoadError, Loading } from "@/components/QueryState";

interface MovieDetailsPageProps {
  movieId: string | null;
  onPageChange: (page: string, movieId?: string) => void;
}

export const MovieDetailsPage = ({ movieId, onPageChange }: MovieDetailsPageProps) => {
  const query = useQuery({
    queryKey: ["movie", movieId],
    queryFn: () => api.movies.get(movieId!),
    enabled: !!movieId,
  });
  const movie = query.data;

  return (
    <div className="min-h-screen bg-gradient-cinema">
      <div className="container mx-auto px-4 py-8">
        <Button variant="ghost" onClick={() => onPageChange("home")} className="mb-6 text-white hover:bg-white/10">
          ← Back to Home
        </Button>

        {!movieId ? <LoadError error={new Error("No movie selected")} /> :
          query.isLoading ? <Loading /> :
          query.isError || !movie ? <LoadError error={query.error} onRetry={() => query.refetch()} /> : (
            <div className="grid lg:grid-cols-3 gap-8">
              <div className="lg:col-span-1">
                <Card className="overflow-hidden bg-card/50 border-border/50 aspect-[2/3]">
                  <MoviePoster movie={movie} />
                </Card>
              </div>

              <div className="lg:col-span-2 space-y-6">
                <div>
                  <div className="flex items-center gap-4 mb-4 flex-wrap">
                    <h1 className="text-4xl font-bold text-white">{movie.title}</h1>
                    <Badge className="bg-primary text-primary-foreground">{movieStatusLabel[movie.status]}</Badge>
                  </div>

                  <div className="flex items-center gap-6 text-muted-foreground mb-6 flex-wrap">
                    {displayRating(movie) != null && (
                      <div className="flex items-center gap-2">
                        <Star className="w-5 h-5 text-yellow-400 fill-current" />
                        <span className="text-white font-semibold">{displayRating(movie)!.toFixed(1)} / 5</span>
                        {movie.reviewCount > 0 && <span className="text-sm">({movie.reviewCount} review{movie.reviewCount > 1 ? "s" : ""})</span>}
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <Clock className="w-5 h-5" />
                      <span>{movie.durationMinutes} minutes</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="w-5 h-5" />
                      <span>{formatDate(movie.releaseDate)}</span>
                    </div>
                    <span>{movie.language}</span>
                  </div>

                  <div className="flex gap-3 mb-6">
                    {movie.status === "NOW_SHOWING" && (
                      <Button className="bg-gradient-accent hover:shadow-glow" onClick={() => onPageChange("booking", String(movie.id))}>
                        Book Tickets
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      className="text-white border-white/20 hover:bg-white/10"
                      onClick={() => window.open(trailerLink(movie), "_blank", "noopener")}
                    >
                      <Play className="w-4 h-4 mr-2" />
                      Watch Trailer
                    </Button>
                  </div>
                </div>

                <div>
                  <h3 className="text-xl font-semibold text-white mb-3">Synopsis</h3>
                  <p className="text-muted-foreground leading-relaxed">{movie.description || "No synopsis yet."}</p>
                </div>

                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-3">Director</h3>
                    <p className="text-muted-foreground">{movie.director || "—"}</p>
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-3">Genre</h3>
                    <p className="text-muted-foreground">{movie.genre || "—"}</p>
                  </div>
                </div>

                {movie.cast && (
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-3">Cast</h3>
                    <div className="flex flex-wrap gap-2">
                      {movie.cast.split(",").map((actor) => actor.trim()).filter(Boolean).map((actor) => (
                        <Badge key={actor} variant="outline" className="text-white border-white/20">{actor}</Badge>
                      ))}
                    </div>
                  </div>
                )}

                <ReviewsSection movieId={movie.id} />
              </div>
            </div>
          )}
      </div>
    </div>
  );
};
