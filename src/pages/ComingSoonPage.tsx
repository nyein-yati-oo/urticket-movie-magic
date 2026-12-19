import { useQuery } from "@tanstack/react-query";
import { MovieCard } from "@/components/movies/MovieCard";
import { api } from "@/lib/api";
import { Empty, LoadError, Loading } from "@/components/QueryState";

interface ComingSoonPageProps {
  onPageChange: (page: string, movieId?: string) => void;
  isAuthenticated: boolean;
}

export const ComingSoonPage = ({ onPageChange }: ComingSoonPageProps) => {
  const query = useQuery({
    queryKey: ["movies", "COMING_SOON"],
    queryFn: () => api.movies.list({ status: "COMING_SOON" }),
  });

  return (
    <div className="min-h-screen bg-gradient-cinema">
      <div className="container mx-auto px-4 py-8">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-foreground mb-4">Coming Soon</h1>
          <p className="text-muted-foreground">Get ready for these upcoming blockbusters</p>
        </div>

        {query.isLoading ? <Loading /> :
          query.isError ? <LoadError error={query.error} onRetry={() => query.refetch()} /> :
          (query.data ?? []).length === 0 ? <Empty text="No upcoming movies announced yet." /> : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {query.data!.map((movie) => (
                <MovieCard key={movie.id} movie={movie} onViewDetails={(id) => onPageChange("details", id)} />
              ))}
            </div>
          )}
      </div>
    </div>
  );
};
