import { MovieCard } from "@/components/movies/MovieCard";

interface ComingSoonPageProps {
  onPageChange: (page: string, movieId?: string) => void;
  isAuthenticated: boolean;
}

export const ComingSoonPage = ({ onPageChange, isAuthenticated }: ComingSoonPageProps) => {
  const comingSoonMovies = [
    {
      id: "5",
      title: "Avatar: The Way of Water",
      image: "/lovable-uploads/avatar2.jpg",
      duration: "192 min",
      rating: 8.1,
      genre: "Sci-Fi",
      releaseDate: "Dec 16, 2022",
      ageRating: "PG-13"
    },
    {
      id: "6",
      title: "Black Panther: Wakanda Forever",
      image: "/lovable-uploads/blackpanther2.jpg",
      duration: "161 min",
      rating: 7.3,
      genre: "Action",
      releaseDate: "Nov 11, 2022",
      ageRating: "PG-13"
    },
    {
      id: "7",
      title: "Fast X",
      image: "/lovable-uploads/fastx.jpg",
      duration: "141 min",
      rating: 5.8,
      genre: "Action",
      releaseDate: "May 19, 2023",
      ageRating: "PG-13"
    },
    {
      id: "8",
      title: "Indiana Jones 5",
      image: "/lovable-uploads/indiana5.jpg",
      duration: "154 min",
      rating: 6.5,
      genre: "Adventure",
      releaseDate: "Jun 30, 2023",
      ageRating: "PG-13"
    }
  ];

  return (
    <div className="min-h-screen bg-gradient-cinema">
      <div className="container mx-auto px-4 py-8">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-foreground mb-4">Coming Soon</h1>
          <p className="text-muted-foreground">Get ready for these upcoming blockbusters</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {comingSoonMovies.map((movie) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              onBookTicket={(id) => onPageChange("booking", id)}
              onViewDetails={(id) => onPageChange("details", id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
};