import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FoodComboCard } from "@/components/movies/FoodComboCard";
import { Badge } from "@/components/ui/badge";
import { ChevronDown, ArrowLeft } from "lucide-react";

interface BookingPageProps {
  movieId?: string | null;
}

export const BookingPage = ({ movieId }: BookingPageProps) => {
  const navigate = useNavigate();
  const [step, setStep] = useState<'cinema' | 'seats'>('cinema');
  const [selectedCinema, setSelectedCinema] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>('01');
  const [selectedShowtime, setSelectedShowtime] = useState<string>('');
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [foodCombos, setFoodCombos] = useState<Record<string, number>>({});

  const movie = {
    title: "Horror Express (Sub: English)",
    duration: "1h 31m",
    genre: "Horror",
    cinema: "J Cineplex (Junction City)",
    image: "/lovable-uploads/horror-express.jpg"
  };

  const dates = [
    { date: "31", day: "Thu" },
    { date: "01", day: "Fri" },
    { date: "02", day: "Sat" }
  ];

  const cinemas = [
    { name: "CINEMA 02", showtimes: [{ time: "15:00", type: "2D" }] },
    { name: "CINEMA 03", showtimes: [{ time: "10:50", type: "2D" }] }
  ];

  const seatPricing = [
    { price: "5000KS", color: "bg-blue-200" },
    { price: "11000KS", color: "bg-green-200" },
    { price: "12000KS", color: "bg-yellow-200" },
    { price: "26000KS", color: "bg-purple-200" }
  ];

  const combos = [
    {
      id: "milo-combo",
      name: "MiLo Combo",
      image: "/lovable-uploads/milo-combo.jpg",
      price: 14,
      items: ["MiLo Drink", "Popcorn", "Snacks"]
    },
    {
      id: "fa-combo", 
      name: "FA Combo",
      image: "/lovable-uploads/fa-combo.jpg",
      price: 5,
      items: ["Drink", "Large Popcorn"]
    },
    {
      id: "tissue-combo",
      name: "Tissue Peach Combo", 
      image: "/lovable-uploads/tissue-combo.jpg",
      price: 18,
      items: ["Peach Drink", "Tissues", "Snacks"]
    }
  ];

  const handleFoodQuantityChange = (id: string, quantity: number) => {
    setFoodCombos(prev => ({
      ...prev,
      [id]: quantity
    }));
  };

  const seatRows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'J', 'K', 'L', 'M'];
  const seatNumbers = Array.from({length: 14}, (_, i) => i + 1);

  const getSeatPrice = (row: string, num: number) => {
    if (['A', 'B'].includes(row)) return '26000KS';
    if (['C', 'D', 'E'].includes(row)) return '12000KS';
    if (['F', 'G', 'H'].includes(row)) return '11000KS';
    return '5000KS';
  };

  const getSeatColor = (row: string, num: number) => {
    const price = getSeatPrice(row, num);
    switch (price) {
      case '26000KS': return 'bg-purple-200 hover:bg-purple-300';
      case '12000KS': return 'bg-yellow-200 hover:bg-yellow-300';
      case '11000KS': return 'bg-green-200 hover:bg-green-300';
      default: return 'bg-blue-200 hover:bg-blue-300';
    }
  };

  const getSeatStatus = (row: string, num: number) => {
    const seatId = `${row}${num}`;
    if (selectedSeats.includes(seatId)) return 'selected';
    if (['A1', 'A2', 'B1', 'B2'].includes(seatId)) return 'reserved';
    return 'available';
  };

  const handleSeatClick = (row: string, num: number) => {
    const seatId = `${row}${num}`;
    const status = getSeatStatus(row, num);
    
    if (status === 'reserved') return;
    
    setSelectedSeats(prev => 
      prev.includes(seatId) 
        ? prev.filter(s => s !== seatId)
        : [...prev, seatId]
    );
  };

  const getSeatClass = (status: string, row: string, num: number) => {
    const baseColor = getSeatColor(row, num);
    switch (status) {
      case 'selected':
        return 'bg-primary text-primary-foreground border-2 border-primary';
      case 'reserved':
        return 'bg-muted text-muted-foreground cursor-not-allowed';
      default:
        return `${baseColor} text-foreground border border-border cursor-pointer`;
    }
  };

  const totalFoodPrice = Object.entries(foodCombos).reduce((total, [id, quantity]) => {
    const combo = combos.find(c => c.id === id);
    return total + (combo ? combo.price * quantity : 0);
  }, 0);

  const seatPrice = selectedSeats.reduce((total, seatId) => {
    const row = seatId.charAt(0);
    const num = parseInt(seatId.slice(1));
    const price = getSeatPrice(row, num);
    return total + parseInt(price.replace('KS', ''));
  }, 0);

  const totalPrice = seatPrice + (totalFoodPrice * 1000); // Convert food price to KS

  if (step === 'cinema') {
    return (
      <div className="min-h-screen bg-gradient-cinema">
        <div className="container mx-auto px-4 py-8 max-w-md">
          {/* Header */}
          <div className="flex items-center mb-6">
          <ArrowLeft 
            className="w-6 h-6 text-foreground mr-4 cursor-pointer" 
            onClick={() => {
              console.log('Back arrow clicked');
              navigate('/');
            }}
          />
            <h1 className="text-xl font-bold text-foreground">{movie.cinema}</h1>
          </div>

          {/* Movie Info */}
          <Card className="p-4 mb-6 bg-card/50 border-border/50">
            <div className="flex space-x-4">
              <img
                src={movie.image}
                alt={movie.title}
                className="w-16 h-20 rounded object-cover"
              />
              <div>
                <h2 className="font-bold text-foreground">{movie.title}</h2>
                <div className="flex items-center space-x-2 mt-1">
                  <Badge variant="secondary" className="text-xs">{movie.duration}</Badge>
                  <Badge variant="outline" className="text-xs">{movie.genre}</Badge>
                </div>
                <p className="text-sm text-muted-foreground mt-1">{movie.cinema}</p>
              </div>
            </div>
          </Card>

          {/* Date Selection */}
          <div className="mb-6">
            <p className="text-foreground font-medium mb-4">Pick the date you want to checkout for ticket</p>
            <div className="flex justify-center space-x-4">
              {dates.map((dateObj) => (
                <button
                  key={dateObj.date}
                  onClick={() => setSelectedDate(dateObj.date)}
                  className={`px-4 py-3 rounded-lg text-center ${
                    selectedDate === dateObj.date
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                  }`}
                >
                  <div className="text-xl font-bold">{dateObj.date}</div>
                  <div className="text-xs">{dateObj.day}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Cinema Selection */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-4">
              <p className="text-foreground font-medium">Please select the showtime</p>
              <ChevronDown className="w-4 h-4 text-muted-foreground" />
            </div>
            
            <div className="space-y-4">
              {cinemas.map((cinema) => (
                <div key={cinema.name}>
                  <h3 className="font-bold text-foreground mb-2">{cinema.name}</h3>
                  <div className="flex space-x-2">
                    {cinema.showtimes.map((showtime) => (
                      <button
                        key={`${cinema.name}-${showtime.time}`}
                        onClick={() => {
                          setSelectedCinema(cinema.name);
                          setSelectedShowtime(showtime.time);
                        }}
                        className={`px-4 py-2 rounded-lg font-medium ${
                          selectedCinema === cinema.name && selectedShowtime === showtime.time
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                        }`}
                      >
                        {showtime.time} <span className="text-xs ml-1">{showtime.type}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Seat Selection Indicator */}
          <div className="mb-6">
            <div className="flex items-center justify-between">
              <p className="text-foreground font-medium">Select the seat which you want to book or buy</p>
              <ChevronDown className="w-4 h-4 text-muted-foreground" />
            </div>
          </div>

          {/* Next Button */}
          <Button 
            onClick={() => setStep('seats')}
            disabled={!selectedCinema || !selectedShowtime}
            className="w-full bg-gradient-accent hover:shadow-glow text-lg font-bold py-3"
          >
            Select Seats
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-cinema">
      <div className="container mx-auto px-4 py-8 max-w-md">
        {/* Header */}
        <div className="flex items-center mb-6">
          <ArrowLeft 
            className="w-6 h-6 text-foreground mr-4 cursor-pointer" 
            onClick={() => {
              console.log('Back arrow clicked - seats step');
              if (step === 'seats') {
                setStep('cinema');
              } else {
                navigate('/');
              }
            }}
          />
          <h1 className="text-xl font-bold text-foreground">{movie.cinema}</h1>
        </div>

        {/* Movie Info */}
        <Card className="p-4 mb-6 bg-card/50 border-border/50">
          <div className="flex space-x-4">
            <img
              src={movie.image}
              alt={movie.title}
              className="w-16 h-20 rounded object-cover"
            />
            <div>
              <h2 className="font-bold text-foreground">{movie.title}</h2>
              <div className="flex items-center space-x-2 mt-1">
                <Badge variant="secondary" className="text-xs">{movie.duration}</Badge>
                <Badge variant="outline" className="text-xs">{movie.genre}</Badge>
              </div>
              <p className="text-sm text-muted-foreground mt-1">{movie.cinema}</p>
            </div>
          </div>
        </Card>

        {/* Selected Cinema & Time */}
        <Card className="p-4 mb-6 bg-card/50 border-border/50">
          <div className="text-center">
            <h3 className="font-bold text-foreground mb-2">{selectedCinema}</h3>
            <Button variant="default" className="mb-2">
              {selectedShowtime} 2D
            </Button>
          </div>
        </Card>

        {/* Seat Selection */}
        <Card className="p-4 mb-6 bg-card/50 border-border/50">
          <p className="text-center text-foreground font-medium mb-4">Select the seat which you want to book or buy</p>
          

          {/* Screen */}
          <div className="mb-6">
            <p className="text-center text-muted-foreground text-sm mb-2">SCREEN</p>
            <div className="bg-gradient-accent rounded-lg h-2 mb-4 relative">
              <div className="absolute inset-0 bg-gradient-to-b from-transparent to-white/20 rounded-lg"></div>
            </div>
          </div>

          {/* Seat Pricing */}
          <div className="flex justify-center space-x-4 mb-4">
            {seatPricing.map((pricing, index) => (
              <div key={index} className="text-center">
                <div className={`w-6 h-6 ${pricing.color} rounded border mx-auto mb-1`}></div>
                <span className="text-xs text-muted-foreground">{pricing.price}</span>
              </div>
            ))}
          </div>

          {/* Seats Grid */}
          <div className="space-y-1 mb-4">
            {seatRows.map((row) => (
              <div key={row} className="flex items-center justify-center space-x-1">
                <span className="w-6 text-center text-xs font-bold text-muted-foreground">{row}</span>
                <div className="flex space-x-1">
                  {seatNumbers.map((num) => {
                    const status = getSeatStatus(row, num);
                    return (
                      <button
                        key={`${row}${num}`}
                        onClick={() => handleSeatClick(row, num)}
                        className={`w-6 h-6 rounded text-xs font-bold transition-colors ${getSeatClass(status, row, num)}`}
                        disabled={status === 'reserved'}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Summary */}
        {selectedSeats.length > 0 && (
          <Card className="p-4 mb-6 bg-card/50 border-border/50">
            <h4 className="font-bold text-foreground mb-2">Check out summary</h4>
            <div className="text-sm space-y-1">
              <div className="flex justify-between">
                <span>Selected Seats:</span>
                <span>{selectedSeats.join(', ')}</span>
              </div>
              <div className="flex justify-between">
                <span>Total Price:</span>
                <span className="font-bold">{totalPrice}KS</span>
              </div>
            </div>
          </Card>
        )}

        {/* Next Button */}
        <Button 
          disabled={selectedSeats.length === 0}
          className="w-full bg-gradient-accent hover:shadow-glow text-lg font-bold py-3"
        >
          NEXT
        </Button>
      </div>
    </div>
  );
};