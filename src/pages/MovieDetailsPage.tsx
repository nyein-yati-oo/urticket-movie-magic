import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Clock, Star, Calendar, Play, Heart, Share2 } from "lucide-react";

interface MovieDetailsPageProps {
  movieId: string | null;
  onPageChange: (page: string, movieId?: string) => void;
}

export const MovieDetailsPage = ({ movieId, onPageChange }: MovieDetailsPageProps) => {
  const [isLiked, setIsLiked] = useState(false);

  // Mock movie database - in real app this would come from an API
  const movieDatabase = {
    "1": {
      id: "1",
      title: "Spider-Man: No Way Home",
      image: "https://images.unsplash.com/photo-1635805737707-575885ab0820?w=300&h=450&fit=crop",
      duration: "148 minutes",
      rating: 8.4,
      genre: "Action, Adventure, Sci-Fi",
      releaseDate: "2021-12-17",
      ageRating: "PG-13",
      description: "With Spider-Man's identity now revealed, Peter asks Doctor Strange for help. When a spell goes wrong, dangerous foes from other worlds start to appear, forcing Peter to discover what it truly means to be Spider-Man.",
      director: "Jon Watts",
      cast: ["Tom Holland", "Zendaya", "Benedict Cumberbatch", "Jacob Batalon"],
      trailerUrl: "https://www.youtube.com/watch?v=JfVOs4VSpmA"
    },
    "2": {
      id: "2",
      title: "The Batman",
      image: "https://images.unsplash.com/photo-1509347528160-9329be634b1f?w=300&h=450&fit=crop",
      duration: "176 minutes",
      rating: 7.8,
      genre: "Action, Crime, Drama",
      releaseDate: "2022-03-04",
      ageRating: "PG-13",
      description: "When a sadistic serial killer begins murdering key political figures in Gotham, Batman is forced to investigate the city's hidden corruption and question his family's involvement.",
      director: "Matt Reeves",
      cast: ["Robert Pattinson", "Zoë Kravitz", "Paul Dano", "Jeffrey Wright"],
      trailerUrl: "https://www.youtube.com/watch?v=mqqft2x_Aa4"
    },
    "3": {
      id: "3",
      title: "Top Gun: Maverick",
      image: "https://images.unsplash.com/photo-1540979388789-6cee28a1cdc9?w=300&h=450&fit=crop",
      duration: "130 minutes",
      rating: 8.3,
      genre: "Action, Drama",
      releaseDate: "2022-05-27",
      ageRating: "PG-13",
      description: "After thirty years, Maverick is still pushing the envelope as a top naval aviator, but must confront ghosts of his past when he leads TOP GUN's elite graduates on a mission that demands the ultimate sacrifice.",
      director: "Joseph Kosinski",
      cast: ["Tom Cruise", "Miles Teller", "Jennifer Connelly", "Jon Hamm"],
      trailerUrl: "https://www.youtube.com/watch?v=qSqVVswa420"
    },
    "4": {
      id: "4",
      title: "Doctor Strange in the Multiverse of Madness",
      image: "https://images.unsplash.com/photo-1578662996442-48f60103fc96?w=300&h=450&fit=crop",
      duration: "126 minutes",
      rating: 6.9,
      genre: "Action, Adventure, Fantasy",
      releaseDate: "2022-05-06",
      ageRating: "PG-13",
      description: "Dr. Stephen Strange casts a forbidden spell that opens the doorway to the multiverse, including alternate versions of himself, whose threat to humanity is too great for the combined forces of Strange, Wong, and Wanda Maximoff.",
      director: "Sam Raimi",
      cast: ["Benedict Cumberbatch", "Elizabeth Olsen", "Chiwetel Ejiofor", "Benedict Wong"],
      trailerUrl: "https://www.youtube.com/watch?v=aWzlQ2N6qqg"
    },
    "5": {
      id: "5",
      title: "Avatar: The Way of Water",
      image: "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=300&h=450&fit=crop",
      duration: "192 minutes",
      rating: 8.1,
      genre: "Action, Adventure, Sci-Fi",
      releaseDate: "2022-12-16",
      ageRating: "PG-13",
      description: "Jake Sully lives with his newfound family formed on the extrasolar moon Pandora. Once a familiar threat returns to finish what was previously started, Jake must work with Neytiri and the army of the Na'vi race to protect their planet.",
      director: "James Cameron",
      cast: ["Sam Worthington", "Zoe Saldana", "Sigourney Weaver", "Stephen Lang"],
      trailerUrl: "https://www.youtube.com/watch?v=d9MyW72ELq0"
    },
    "6": {
      id: "6",
      title: "Black Panther: Wakanda Forever",
      image: "https://images.unsplash.com/photo-1626814026160-2237a95fc5a0?w=300&h=450&fit=crop",
      duration: "161 minutes",
      rating: 7.3,
      genre: "Action, Adventure, Drama",
      releaseDate: "2022-11-11",
      ageRating: "PG-13",
      description: "The people of Wakanda fight to protect their home from intervening world powers as they mourn the death of King T'Challa.",
      director: "Ryan Coogler",
      cast: ["Angela Bassett", "Letitia Wright", "Lupita Nyong'o", "Danai Gurira"],
      trailerUrl: "https://www.youtube.com/watch?v=RlOB3UALvrQ"
    },
    "7": {
      id: "7",
      title: "Fast X",
      image: "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?w=300&h=450&fit=crop",
      duration: "141 minutes",
      rating: 5.8,
      genre: "Action, Adventure, Crime",
      releaseDate: "2023-05-19",
      ageRating: "PG-13",
      description: "Dom Toretto and his family are targeted by the vengeful son of drug kingpin Hernan Reyes.",
      director: "Louis Leterrier",
      cast: ["Vin Diesel", "Michelle Rodriguez", "Tyrese Gibson", "Ludacris"],
      trailerUrl: "https://www.youtube.com/watch?v=32RAq6JzY-w"
    },
    "8": {
      id: "8",
      title: "Indiana Jones and the Dial of Destiny",
      image: "https://images.unsplash.com/photo-1518709268805-4e9042af2176?w=300&h=450&fit=crop",
      duration: "154 minutes",
      rating: 6.5,
      genre: "Action, Adventure",
      releaseDate: "2023-06-30",
      ageRating: "PG-13",
      description: "Archaeologist Indiana Jones races against time to retrieve a legendary artifact that can change the course of history.",
      director: "James Mangold",
      cast: ["Harrison Ford", "Phoebe Waller-Bridge", "Antonio Banderas", "John Rhys-Davies"],
      trailerUrl: "https://www.youtube.com/watch?v=ZVDUq_bxqaw"
    }
  };

  // Get the specific movie data based on movieId
  const movie = movieDatabase[movieId as keyof typeof movieDatabase] || movieDatabase["1"];

  const handleWatchTrailer = () => {
    window.open(movie.trailerUrl, '_blank');
  };

  return (
    <div className="min-h-screen bg-gradient-cinema">
      <div className="container mx-auto px-4 py-8">
        <Button 
          variant="ghost" 
          onClick={() => onPageChange("home")}
          className="mb-6 text-white hover:bg-white/10"
        >
          ← Back to Home
        </Button>

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Movie Poster */}
          <div className="lg:col-span-1">
            <Card className="overflow-hidden bg-card/50 border-border/50">
              <img
                src={movie.image}
                alt={movie.title}
                className="w-full aspect-[2/3] object-cover"
              />
            </Card>
          </div>

          {/* Movie Details */}
          <div className="lg:col-span-2 space-y-6">
            <div>
              <div className="flex items-center gap-4 mb-4">
                <h1 className="text-4xl font-bold text-white">{movie.title}</h1>
                <Badge className="bg-primary text-primary-foreground">
                  {movie.ageRating}
                </Badge>
              </div>

              <div className="flex items-center gap-6 text-muted-foreground mb-6">
                <div className="flex items-center gap-2">
                  <Star className="w-5 h-5 text-yellow-400 fill-current" />
                  <span className="text-white font-semibold">{movie.rating}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5" />
                  <span>{movie.duration}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="w-5 h-5" />
                  <span>{movie.releaseDate}</span>
                </div>
              </div>

              <div className="flex gap-3 mb-6">
                <Button 
                  className="bg-gradient-accent hover:shadow-glow"
                  onClick={() => onPageChange("booking", movie.id)}
                >
                  Book Tickets
                </Button>
                <Button 
                  variant="outline" 
                  className="text-white border-white/20 hover:bg-white/10"
                  onClick={handleWatchTrailer}
                >
                  <Play className="w-4 h-4 mr-2" />
                  Watch Trailer
                </Button>
                <Button 
                  variant="ghost" 
                  size="icon"
                  className="text-white hover:bg-white/10"
                  onClick={() => setIsLiked(!isLiked)}
                >
                  <Heart className={`w-5 h-5 ${isLiked ? 'fill-red-500 text-red-500' : ''}`} />
                </Button>
                <Button 
                  variant="ghost" 
                  size="icon"
                  className="text-white hover:bg-white/10"
                >
                  <Share2 className="w-5 h-5" />
                </Button>
              </div>
            </div>

            <div>
              <h3 className="text-xl font-semibold text-white mb-3">Synopsis</h3>
              <p className="text-muted-foreground leading-relaxed">{movie.description}</p>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <h3 className="text-lg font-semibold text-white mb-3">Director</h3>
                <p className="text-muted-foreground">{movie.director}</p>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-white mb-3">Genre</h3>
                <p className="text-muted-foreground">{movie.genre}</p>
              </div>
            </div>

            <div>
              <h3 className="text-lg font-semibold text-white mb-3">Cast</h3>
              <div className="flex flex-wrap gap-2">
                {movie.cast.map((actor, index) => (
                  <Badge key={index} variant="outline" className="text-white border-white/20">
                    {actor}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};