import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MovieCard, MoviePoster, trailerLink } from "@/components/movies/MovieCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Search } from "lucide-react";
import { api } from "@/lib/api";
import { Empty, LoadError, Loading } from "@/components/QueryState";

interface DiscoverPageProps {
  onPageChange: (page: string, movieId?: string) => void;
  isAuthenticated: boolean;
  /** Text typed in the header search box. */
  searchQuery?: string;
}

export const DiscoverPage = ({ onPageChange, searchQuery: initialQuery = "" }: DiscoverPageProps) => {
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);

  useEffect(() => setSearchQuery(initialQuery), [initialQuery]);

  const query = useQuery({ queryKey: ["movies", "all"], queryFn: () => api.movies.list() });
  const movies = useMemo(() => (query.data ?? []).filter((m) => m.status !== "ENDED"), [query.data]);

  // Genres that actually exist in the data, e.g. "Action", "Sci-Fi".
  const genres = useMemo(() => {
    const set = new Set<string>();
    movies.forEach((m) => m.genre?.split(",").forEach((g) => g.trim() && set.add(g.trim().toUpperCase())));
    return [...set].sort();
  }, [movies]);

  const handleGenreToggle = (genre: string) => {
    setSelectedGenres((prev) => (prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre]));
  };

  const filteredMovies = movies.filter((movie) => {
    const matchesSearch = movie.title.toLowerCase().includes(searchQuery.trim().toLowerCase());
    const movieGenres = (movie.genre ?? "").toUpperCase().split(",").map((g) => g.trim());
    const matchesGenre = selectedGenres.length === 0 || selectedGenres.some((g) => movieGenres.includes(g));
    return matchesSearch && matchesGenre;
  });

  const featured = filteredMovies.find((m) => m.status === "NOW_SHOWING" && m.description) ?? filteredMovies[0];

  return (
    <div className="min-h-screen bg-gradient-cinema">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-4">SEARCH MOVIE</h1>
          <div className="max-w-2xl mx-auto relative">
            <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-muted-foreground w-5 h-5" />
            <Input
              type="text"
              aria-label="Search for movies"
              placeholder="Search for movies..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-12 h-12 bg-secondary/50 border-border/50 text-foreground"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Sidebar - Filters */}
          <div className="lg:col-span-1">
            <div className="bg-card/50 border border-border/50 rounded-lg p-6 sticky top-24">
              <div className="flex items-center space-x-2 mb-6">
                <span className="text-sm font-medium text-foreground">🔽</span>
                <h3 className="text-lg font-bold text-foreground">SEARCH FILTER</h3>
              </div>
              <div className="space-y-4">
                <h4 className="font-semibold text-foreground">GENRES</h4>
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {genres.map((genre) => (
                    <div key={genre} className="flex items-center space-x-2">
                      <Checkbox
                        id={`genre-${genre}`}
                        checked={selectedGenres.includes(genre)}
                        onCheckedChange={() => handleGenreToggle(genre)}
                      />
                      <label
                        htmlFor={`genre-${genre}`}
                        className="text-sm text-muted-foreground cursor-pointer hover:text-foreground transition-colors"
                      >
                        {genre}
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Main Content */}
          <div className="lg:col-span-3">
            {query.isLoading ? <Loading /> :
              query.isError ? <LoadError error={query.error} onRetry={() => query.refetch()} /> :
              filteredMovies.length === 0 ? <Empty text="No movies match your search." /> : (
                <>
                  {featured && (
                    <div className="mb-8">
                      <div className="relative rounded-lg overflow-hidden bg-card/50 border border-border/50">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6">
                          <div className="h-64 rounded overflow-hidden">
                            <MoviePoster movie={featured} />
                          </div>
                          <div className="space-y-4">
                            <h2 className="text-2xl font-bold text-foreground">{featured.title}</h2>
                            <p className="text-muted-foreground">{featured.description ?? "No description yet."}</p>
                            <div className="flex items-center gap-4 flex-wrap">
                              <Button variant="outline" onClick={() => onPageChange("details", String(featured.id))}>
                                View Details
                              </Button>
                              <Button variant="outline" onClick={() => window.open(trailerLink(featured), "_blank", "noopener")}>
                                🎬 Watch Trailer
                              </Button>
                              {featured.status === "NOW_SHOWING" && (
                                <Button className="bg-gradient-accent hover:shadow-glow" onClick={() => onPageChange("booking", String(featured.id))}>
                                  BOOK TICKET
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredMovies.map((movie) => (
                      <MovieCard
                        key={movie.id}
                        movie={movie}
                        onBookTicket={(id) => onPageChange("booking", id)}
                        onViewDetails={(id) => onPageChange("details", id)}
                      />
                    ))}
                  </div>
                </>
              )}
          </div>
        </div>
      </div>
    </div>
  );
};
