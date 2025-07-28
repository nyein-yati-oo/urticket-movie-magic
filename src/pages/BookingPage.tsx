import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FoodComboCard } from "@/components/movies/FoodComboCard";
import { Badge } from "@/components/ui/badge";

interface BookingPageProps {
  movieId?: string | null;
}

export const BookingPage = ({ movieId }: BookingPageProps) => {
  const [selectedSeats, setSelectedSeats] = useState<string[]>(["D5", "D6", "D7"]);
  const [foodCombos, setFoodCombos] = useState<Record<string, number>>({
    "fa-combo": 2
  });

  const movie = {
    title: "The Suicide Squad",
    duration: "115 minutes",
    cinema: "CGV Hung Vuong",
    room: "Room 2D 1",
    date: "October 8, 2021",
    time: "18:30 - 20:25",
    seats: "D5 D6 D7",
    price: 30
  };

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

  const seatRows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const seatNumbers = Array.from({length: 12}, (_, i) => i + 1);

  const getSeatStatus = (row: string, num: number) => {
    const seatId = `${row}${num}`;
    if (selectedSeats.includes(seatId)) return 'selected';
    if (['A1', 'A2', 'B1', 'B2'].includes(seatId)) return 'reserved';
    return 'available';
  };

  const getSeatClass = (status: string) => {
    switch (status) {
      case 'selected':
        return 'bg-primary text-primary-foreground';
      case 'reserved':
        return 'bg-muted text-muted-foreground';
      default:
        return 'bg-secondary hover:bg-secondary/80 text-secondary-foreground';
    }
  };

  const totalFoodPrice = Object.entries(foodCombos).reduce((total, [id, quantity]) => {
    const combo = combos.find(c => c.id === id);
    return total + (combo ? combo.price * quantity : 0);
  }, 0);

  const totalPrice = movie.price + totalFoodPrice;

  return (
    <div className="min-h-screen bg-gradient-cinema">
      <div className="container mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Food & Beverage Selection */}
          <div className="lg:col-span-2 space-y-8">
            {/* Food Combos */}
            <section>
              <h2 className="text-2xl font-bold text-foreground mb-6">Food & Beverage</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {combos.map((combo) => (
                  <FoodComboCard
                    key={combo.id}
                    combo={combo}
                    quantity={foodCombos[combo.id] || 0}
                    onQuantityChange={handleFoodQuantityChange}
                  />
                ))}
              </div>
            </section>

            {/* Seat Selection */}
            <section>
              <h2 className="text-2xl font-bold text-foreground mb-6">Select Your Seats</h2>
              <Card className="p-6 bg-card/50 border-border/50">
                {/* Screen */}
                <div className="mb-8">
                  <div className="bg-gradient-accent rounded-lg h-4 mb-4 relative">
                    <div className="absolute inset-0 bg-gradient-to-b from-transparent to-white/20 rounded-lg"></div>
                  </div>
                  <p className="text-center text-muted-foreground text-sm">SCREEN</p>
                </div>

                {/* Seats Grid */}
                <div className="space-y-3 mb-6">
                  {seatRows.map((row) => (
                    <div key={row} className="flex items-center justify-center space-x-2">
                      <span className="w-8 text-center font-bold text-muted-foreground">{row}</span>
                      <div className="flex space-x-1">
                        {seatNumbers.map((num) => {
                          const status = getSeatStatus(row, num);
                          return (
                            <button
                              key={`${row}${num}`}
                              className={`w-8 h-8 rounded text-xs font-bold transition-colors ${getSeatClass(status)}`}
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

                {/* Legend */}
                <div className="flex items-center justify-center space-x-6 text-sm">
                  <div className="flex items-center space-x-2">
                    <div className="w-4 h-4 bg-secondary rounded"></div>
                    <span className="text-muted-foreground">Available</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <div className="w-4 h-4 bg-primary rounded"></div>
                    <span className="text-muted-foreground">Selected</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <div className="w-4 h-4 bg-muted rounded"></div>
                    <span className="text-muted-foreground">Reserved</span>
                  </div>
                </div>
              </Card>
            </section>
          </div>

          {/* Booking Summary */}
          <div className="lg:col-span-1">
            <Card className="p-6 bg-card/50 border-border/50 sticky top-24">
              <div className="space-y-6">
                {/* Movie Poster */}
                <div className="text-center">
                  <img
                    src="/lovable-uploads/suicide-squad-poster.jpg"
                    alt={movie.title}
                    className="w-32 h-48 mx-auto rounded-lg object-cover mb-4"
                  />
                  <h3 className="font-bold text-foreground text-lg">{movie.title}</h3>
                  <p className="text-sm text-muted-foreground">{movie.duration}</p>
                </div>

                {/* Booking Details */}
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Cinema:</span>
                    <span className="text-foreground font-medium">{movie.cinema}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Room:</span>
                    <span className="text-foreground font-medium">{movie.room}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Schedule:</span>
                    <span className="text-success font-medium">{movie.date}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Showtime:</span>
                    <span className="text-success font-medium">{movie.time}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Picked Seat:</span>
                    <span className="text-success font-medium">{movie.seats}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Price:</span>
                    <span className="text-foreground font-medium">${movie.price}</span>
                  </div>
                </div>

                {/* Food Summary */}
                {totalFoodPrice > 0 && (
                  <div className="border-t border-border pt-4">
                    <h4 className="font-semibold text-foreground mb-3">FOOD & BEVERAGE</h4>
                    {Object.entries(foodCombos).map(([id, quantity]) => {
                      if (quantity === 0) return null;
                      const combo = combos.find(c => c.id === id);
                      if (!combo) return null;
                      return (
                        <div key={id} className="flex justify-between text-sm">
                          <span className="text-muted-foreground">{quantity} x {combo.name}</span>
                          <span className="text-foreground">${combo.price * quantity}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Total */}
                <div className="border-t border-border pt-4">
                  <div className="flex justify-between text-lg font-bold">
                    <span className="text-success">AMOUNT PAYABLE</span>
                    <span className="text-success">${totalPrice}</span>
                  </div>
                </div>

                {/* Next Button */}
                <Button className="w-full bg-gradient-accent hover:shadow-glow text-lg font-bold py-3">
                  NEXT
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};