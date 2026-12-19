import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Clock, Star, Calendar } from "lucide-react";
import { displayRating, formatDate, movieStatusLabel, posterFallback, type Movie } from "@/lib/api";

interface MovieCardProps {
  movie: Movie;
  onBookTicket?: (movieId: string) => void;
  onViewDetails?: (movieId: string) => void;
}

export const trailerLink = (movie: Pick<Movie, "title" | "trailerUrl">) =>
  movie.trailerUrl || `https://www.youtube.com/results?search_query=${encodeURIComponent(movie.title + " trailer")}`;

/** Poster image, or a large emoji when the movie has no posterUrl. */
export const MoviePoster = ({ movie, className = "" }: { movie: Pick<Movie, "title" | "posterUrl">; className?: string }) =>
  movie.posterUrl ? (
    <img src={movie.posterUrl} alt={movie.title} className={`w-full h-full object-cover ${className}`} />
  ) : (
    <div className={`w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/30 to-secondary text-7xl ${className}`}>
      <span role="img" aria-label={movie.title}>{posterFallback(movie.title)}</span>
    </div>
  );

export const MovieCard = ({ movie, onBookTicket, onViewDetails }: MovieCardProps) => {
  const id = String(movie.id);
  const bookable = movie.status === "NOW_SHOWING";

  return (
    <Card className="group relative overflow-hidden bg-card/50 border-border/50 hover:border-primary/50 transition-all duration-300 hover:shadow-movie">
      {/* Movie Poster */}
      <div className="relative aspect-[2/3] overflow-hidden">
        <MoviePoster movie={movie} className="transition-transform duration-300 group-hover:scale-105" />

        {/* Overlay on hover */}
        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-300 flex items-center justify-center">
          <div className="space-y-2 w-full px-4">
            <Button variant="secondary" size="sm" onClick={() => onViewDetails?.(id)} className="w-full">
              View Details
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.open(trailerLink(movie), "_blank", "noopener")}
              className="w-full text-white border-white/20 hover:bg-white/10"
            >
              🎬 Watch Trailer
            </Button>
            {bookable && (
              <Button className="w-full bg-gradient-accent hover:shadow-glow" size="sm" onClick={() => onBookTicket?.(id)}>
                Book Ticket
              </Button>
            )}
          </div>
        </div>

        <Badge className="absolute top-2 left-2 bg-primary text-primary-foreground">
          {movieStatusLabel[movie.status]}
        </Badge>

        {displayRating(movie) != null && (
          <div className="absolute top-2 right-2 flex items-center space-x-1 bg-black/80 rounded px-2 py-1">
            <Star className="w-3 h-3 text-yellow-400 fill-current" />
            <span className="text-xs text-white font-medium">{displayRating(movie)!.toFixed(1)}</span>
          </div>
        )}
      </div>

      {/* Movie Info */}
      <div className="p-4 space-y-3">
        <h3 className="font-bold text-foreground group-hover:text-primary transition-colors duration-200 line-clamp-1">
          {movie.title}
        </h3>

        <div className="space-y-2">
          <div className="flex items-center space-x-2 text-sm text-muted-foreground">
            <Clock className="w-4 h-4" />
            <span>{movie.durationMinutes} min</span>
          </div>
          <div className="flex items-center space-x-2 text-sm text-muted-foreground">
            <Calendar className="w-4 h-4" />
            <span>{formatDate(movie.releaseDate)}</span>
          </div>
        </div>

        {movie.genre && (
          <Badge variant="outline" className="text-xs">{movie.genre}</Badge>
        )}
      </div>
    </Card>
  );
};
