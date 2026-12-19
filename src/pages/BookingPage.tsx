import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, CheckCircle2, Gift, Tag } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { TicketQr } from "@/components/tickets/TicketQr";
import { FoodComboCard } from "@/components/movies/FoodComboCard";
import { MoviePoster } from "@/components/movies/MovieCard";
import { Empty, LoadError, Loading } from "@/components/QueryState";
import {
  api, ApiError, errorMessage, formatDate, formatKs, formatTime,
  type Booking, type BookingRequest, type SeatTier, type SeatView, type Showtime,
} from "@/lib/api";

interface BookingPageProps {
  movieId?: string | null;
  onPageChange?: (page: string, movieId?: string) => void;
}

const MAX_SEATS = 10;

const tierStyle: Record<SeatTier, string> = {
  PREMIUM: "bg-purple-200 hover:bg-purple-300",
  REGULAR: "bg-yellow-200 hover:bg-yellow-300",
  ECONOMY: "bg-green-200 hover:bg-green-300",
  BASIC: "bg-blue-200 hover:bg-blue-300",
};
const tierSwatch: Record<SeatTier, string> = {
  PREMIUM: "bg-purple-200", REGULAR: "bg-yellow-200", ECONOMY: "bg-green-200", BASIC: "bg-blue-200",
};

export const BookingPage = ({ movieId, onPageChange }: BookingPageProps) => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [step, setStep] = useState<"cinema" | "seats" | "food" | "done">("cinema");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [showtime, setShowtime] = useState<Showtime | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [food, setFood] = useState<Record<number, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [promoInput, setPromoInput] = useState("");
  const [promoCode, setPromoCode] = useState(""); // the code the customer pressed Apply on
  const [useReward, setUseReward] = useState(false);

  const movieQuery = useQuery({
    queryKey: ["movie", movieId],
    queryFn: () => api.movies.get(movieId!),
    enabled: !!movieId,
  });
  const showtimesQuery = useQuery({
    queryKey: ["showtimes", "movie", movieId],
    queryFn: () => api.showtimes.list({ movieId: movieId! }),
    enabled: !!movieId,
  });
  const seatMapQuery = useQuery({
    queryKey: ["seatmap", showtime?.id],
    queryFn: () => api.showtimes.seats(showtime!.id),
    enabled: !!showtime && step === "seats",
    refetchInterval: step === "seats" ? 15000 : false, // see seats others just booked
  });
  const foodQuery = useQuery({ queryKey: ["food"], queryFn: () => api.food.list(), enabled: step === "food" });

  const movie = movieQuery.data;
  const showtimes = showtimesQuery.data ?? [];

  const dates = useMemo(() => [...new Set(showtimes.map((s) => s.startsAt.slice(0, 10)))], [showtimes]);
  const activeDate = selectedDate ?? dates[0] ?? null;
  const byTheater = useMemo(() => {
    const map = new Map<string, Showtime[]>();
    showtimes.filter((s) => s.startsAt.startsWith(activeDate ?? "")).forEach((s) => {
      map.set(s.theaterName, [...(map.get(s.theaterName) ?? []), s]);
    });
    return [...map.entries()];
  }, [showtimes, activeDate]);

  const seatMap = seatMapQuery.data;
  const seatsByLabel = useMemo(() => new Map((seatMap?.seats ?? []).map((s) => [s.label, s])), [seatMap]);
  const rows = useMemo(() => {
    const r = new Map<string, SeatView[]>();
    (seatMap?.seats ?? []).forEach((s) => r.set(s.row, [...(r.get(s.row) ?? []), s]));
    return [...r.entries()];
  }, [seatMap]);
  const tierPrices = useMemo(() => {
    const m = new Map<SeatTier, number>();
    (seatMap?.seats ?? []).forEach((s) => m.set(s.tier, s.price));
    return [...m.entries()];
  }, [seatMap]);

  const seatTotal = selectedSeats.reduce((t, l) => t + Number(seatsByLabel.get(l)?.price ?? 0), 0);
  const foodItems = foodQuery.data ?? [];
  const foodTotal = Object.entries(food).reduce((t, [id, q]) => {
    const item = foodItems.find((f) => f.id === Number(id));
    return t + (item ? Number(item.price) * q : 0);
  }, 0);

  const bookingRequest: BookingRequest | null = showtime ? {
    showtimeId: showtime.id,
    seats: selectedSeats,
    food: Object.entries(food).filter(([, q]) => q > 0).map(([id, quantity]) => ({ foodId: Number(id), quantity })),
    promoCode: promoCode || undefined,
    useLoyaltyReward: useReward || undefined,
  } : null;

  // The server works out the final price (promo + loyalty), so the page shows exactly what will be charged.
  const quoteQuery = useQuery({
    queryKey: ["quote", bookingRequest],
    queryFn: () => api.bookings.quote(bookingRequest!),
    enabled: step === "food" && !!bookingRequest && selectedSeats.length > 0,
    placeholderData: (prev) => prev,
  });
  const quote = quoteQuery.data;
  const promoApplied = !!quote?.promoCode && quote.promoDiscount > 0;

  const toggleSeat = (seat: SeatView) => {
    if (seat.status === "BOOKED") return;
    setError(null);
    setSelectedSeats((prev) => {
      if (prev.includes(seat.label)) return prev.filter((s) => s !== seat.label);
      if (prev.length >= MAX_SEATS) {
        setError(`You can book at most ${MAX_SEATS} seats at once.`);
        return prev;
      }
      return [...prev, seat.label];
    });
  };

  const bookMutation = useMutation({
    mutationFn: () => api.bookings.create({
      ...bookingRequest!,
      // Only send a promo code the server accepted in the preview.
      promoCode: promoApplied ? quote!.promoCode! : undefined,
    }),
    onSuccess: (b) => {
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["seatmap"] });
      if (b.status === "PENDING_PAYMENT" && b.paymentReference) {
        // Off to the bank to pay; UrBank sends the customer back to /tickets/{code}.
        navigate(`/bank/pay/${b.paymentReference}`);
        return;
      }
      setBooking(b); // nothing to pay (discounts covered it): confirmed already
      setStep("done");
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["seatmap"] });
      queryClient.invalidateQueries({ queryKey: ["showtimes"] });
      queryClient.invalidateQueries({ queryKey: ["loyalty"] });
    },
    onError: (e) => {
      setError(errorMessage(e));
      if (e instanceof ApiError && e.status === 409) {
        // Someone took a seat first: reload the map and go back to seat picking.
        setSelectedSeats([]);
        setStep("seats");
        seatMapQuery.refetch();
      }
    },
  });

  const goBack = () => {
    setError(null);
    if (step === "food") setStep("seats");
    else if (step === "seats") { setStep("cinema"); setSelectedSeats([]); }
    else onPageChange?.("home");
  };

  // ---- Shared header pieces ----------------------------------------------------

  const header = (
    <div className="flex items-center mb-6">
      {step !== "done" && (
        <button type="button" aria-label="Back" onClick={goBack} className="mr-4">
          <ArrowLeft className="w-6 h-6 text-foreground" />
        </button>
      )}
      <h1 className="text-xl font-bold text-foreground">
        {showtime ? showtime.location : "Book tickets"}
      </h1>
    </div>
  );

  const movieInfo = movie && (
    <Card className="p-4 mb-6 bg-card/50 border-border/50">
      <div className="flex space-x-4">
        <div className="w-16 h-20 rounded overflow-hidden shrink-0 text-3xl">
          <MoviePoster movie={movie} />
        </div>
        <div>
          <h2 className="font-bold text-foreground">{movie.title}</h2>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <Badge variant="secondary" className="text-xs">
              {Math.floor(movie.durationMinutes / 60)}h {movie.durationMinutes % 60}m
            </Badge>
            {movie.genre && <Badge variant="outline" className="text-xs">{movie.genre}</Badge>}
          </div>
          {showtime && (
            <p className="text-sm text-muted-foreground mt-1">
              {showtime.theaterName} · {formatDate(showtime.startsAt)} · {formatTime(showtime.startsAt)} · {showtime.format}
            </p>
          )}
        </div>
      </div>
    </Card>
  );

  const errorBox = error && (
    <p role="alert" className="mb-4 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
      {error}
    </p>
  );

  if (!movieId) {
    return (
      <div className="min-h-screen bg-gradient-cinema container mx-auto px-4 py-8 max-w-md">
        <Empty text="Pick a movie first." />
        <Button className="w-full" onClick={() => onPageChange?.("home")}>Browse movies</Button>
      </div>
    );
  }

  // ---- Step 4: confirmation --------------------------------------------------------

  if (step === "done" && booking) {
    return (
      <div className="min-h-screen bg-gradient-cinema">
        <div className="container mx-auto px-4 py-8 max-w-md space-y-6">
          <div className="text-center space-y-2">
            <CheckCircle2 className="w-14 h-14 text-green-500 mx-auto" />
            <h1 className="text-2xl font-bold text-foreground">Booking confirmed!</h1>
            <p className="text-muted-foreground">Show this QR code at the cinema door. We've also emailed it to {booking.customerEmail}.</p>
          </div>
          <div className="flex justify-center"><TicketQr code={booking.code} size={200} /></div>
          <Card className="p-4 bg-card/50 border-border/50 text-sm space-y-2">
            <div className="flex justify-between"><span>Movie</span><span className="font-medium">{booking.movieTitle}</span></div>
            <div className="flex justify-between"><span>Cinema</span><span>{booking.theaterName}</span></div>
            <div className="flex justify-between"><span>When</span><span>{formatDate(booking.startsAt)} · {formatTime(booking.startsAt)}</span></div>
            <div className="flex justify-between"><span>Seats</span><span>{booking.seats.map((s) => s.label).join(", ")}</span></div>
            {booking.food.length > 0 && (
              <div className="flex justify-between gap-4"><span>Food</span>
                <span className="text-right">{booking.food.map((f) => `${f.quantity}× ${f.name}`).join(", ")}</span>
              </div>
            )}
            {booking.discountTotal > 0 && (
              <div className="flex justify-between text-green-500">
                <span>Discount{booking.promoCode ? ` (${booking.promoCode})` : ""}{booking.loyaltyRewardUsed ? " · free seat" : ""}</span>
                <span>−{formatKs(booking.discountTotal)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-border/50 pt-2 font-bold">
              <span>Total</span><span>{formatKs(booking.total)}</span>
            </div>
          </Card>
          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => onPageChange?.("home")}>Home</Button>
            <Button className="flex-1 bg-gradient-accent" onClick={() => onPageChange?.("profile")}>My bookings</Button>
          </div>
        </div>
      </div>
    );
  }

  // ---- Step 1: date + showtime ------------------------------------------------------

  if (step === "cinema") {
    return (
      <div className="min-h-screen bg-gradient-cinema">
        <div className="container mx-auto px-4 py-8 max-w-md">
          {header}
          {movieQuery.isError && <LoadError error={movieQuery.error} />}
          {movieInfo}

          {showtimesQuery.isLoading ? <Loading text="Loading showtimes…" /> :
            showtimesQuery.isError ? <LoadError error={showtimesQuery.error} onRetry={() => showtimesQuery.refetch()} /> :
            showtimes.length === 0 ? <Empty text="No upcoming showtimes for this movie." /> : (
              <>
                <div className="mb-6">
                  <p className="text-foreground font-medium mb-4">Pick a date</p>
                  <div className="flex justify-center gap-3 flex-wrap">
                    {dates.map((d) => {
                      const date = new Date(d + "T00:00:00");
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => { setSelectedDate(d); setShowtime(null); }}
                          aria-pressed={activeDate === d}
                          className={`px-4 py-3 rounded-lg text-center ${activeDate === d
                            ? "bg-primary text-primary-foreground"
                            : "bg-secondary text-secondary-foreground hover:bg-secondary/80"}`}
                        >
                          <div className="text-xl font-bold">{String(date.getDate()).padStart(2, "0")}</div>
                          <div className="text-xs">{date.toLocaleDateString("en-US", { weekday: "short" })}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mb-6">
                  <p className="text-foreground font-medium mb-4">Select a showtime</p>
                  <div className="space-y-4">
                    {byTheater.map(([theater, list]) => (
                      <div key={theater}>
                        <h3 className="font-bold text-foreground mb-2">{theater}</h3>
                        <div className="flex gap-2 flex-wrap">
                          {list.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              disabled={s.seatsAvailable === 0}
                              onClick={() => setShowtime(s)}
                              aria-pressed={showtime?.id === s.id}
                              className={`px-4 py-2 rounded-lg font-medium disabled:opacity-40 ${showtime?.id === s.id
                                ? "bg-primary text-primary-foreground"
                                : "bg-secondary text-secondary-foreground hover:bg-secondary/80"}`}
                            >
                              {formatTime(s.startsAt)} <span className="text-xs ml-1">{s.format}</span>
                              <span className="block text-[10px] opacity-75">
                                {s.seatsAvailable === 0 ? "Sold out" : `${s.seatsAvailable} seats left`}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <Button
                  onClick={() => { setError(null); setStep("seats"); }}
                  disabled={!showtime}
                  className="w-full bg-gradient-accent hover:shadow-glow text-lg font-bold py-3"
                >
                  Select Seats
                </Button>
              </>
            )}
        </div>
      </div>
    );
  }

  // ---- Step 3: food + pay -------------------------------------------------------------

  if (step === "food") {
    return (
      <div className="min-h-screen bg-gradient-cinema">
        <div className="container mx-auto px-4 py-8 max-w-3xl">
          {header}
          {movieInfo}
          {errorBox}
          <h2 className="text-lg font-bold text-foreground mb-4">Add food & drinks (optional)</h2>
          {foodQuery.isLoading ? <Loading /> :
            foodQuery.isError ? <LoadError error={foodQuery.error} onRetry={() => foodQuery.refetch()} /> : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                {foodItems.map((item) => (
                  <FoodComboCard
                    key={item.id}
                    combo={item}
                    quantity={food[item.id] ?? 0}
                    onQuantityChange={(id, q) => setFood((prev) => ({ ...prev, [id]: q }))}
                  />
                ))}
              </div>
            )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <Card className="p-4 bg-card/50 border-border/50 space-y-3">
              <h4 className="font-bold text-foreground flex items-center gap-2"><Tag className="w-4 h-4" /> Promo code</h4>
              <form
                className="flex gap-2"
                onSubmit={(e) => { e.preventDefault(); setPromoCode(promoInput.trim().toUpperCase()); }}
              >
                <label htmlFor="promo" className="sr-only">Promo code</label>
                <Input id="promo" value={promoInput} onChange={(e) => setPromoInput(e.target.value)}
                  placeholder="e.g. WELCOME10" className="uppercase" autoComplete="off" maxLength={30} />
                {promoCode ? (
                  <Button type="button" variant="outline" onClick={() => { setPromoCode(""); setPromoInput(""); }}>Remove code</Button>
                ) : (
                  <Button type="submit" variant="outline" disabled={!promoInput.trim()}>Apply</Button>
                )}
              </form>
              {promoCode && quote && (
                <p role="status" className={`text-sm ${promoApplied ? "text-green-500" : "text-destructive"}`}>
                  {promoApplied ? `✓ ${quote.promoCode}: ${quote.promoMessage ?? "applied"}` : quote.promoMessage}
                </p>
              )}
            </Card>

            <Card className="p-4 bg-card/50 border-border/50 space-y-3">
              <h4 className="font-bold text-foreground flex items-center gap-2"><Gift className="w-4 h-4" /> Free ticket reward</h4>
              {quote && quote.loyaltyRewardsAvailable > 0 ? (
                <label className="flex items-start gap-3 text-sm cursor-pointer">
                  <Checkbox checked={useReward} onCheckedChange={(v) => setUseReward(v === true)} className="mt-0.5" />
                  <span>
                    Use 1 of your {quote.loyaltyRewardsAvailable} free-seat reward{quote.loyaltyRewardsAvailable > 1 ? "s" : ""}
                    <span className="block text-muted-foreground">The cheapest seat in this booking becomes free.</span>
                  </span>
                </label>
              ) : (
                <p className="text-sm text-muted-foreground">Watch 5 movies with us and your next seat is free. See your progress in Profile.</p>
              )}
            </Card>
          </div>

          <Card className="p-4 mb-6 bg-card/50 border-border/50 text-sm space-y-1" aria-live="polite">
            <h4 className="font-bold text-foreground mb-2">Checkout summary</h4>
            <div className="flex justify-between"><span>Seats ({selectedSeats.join(", ")})</span><span>{formatKs(quote?.seatTotal ?? seatTotal)}</span></div>
            <div className="flex justify-between"><span>Food</span><span>{formatKs(quote?.foodTotal ?? foodTotal)}</span></div>
            {quote && quote.loyaltyDiscount > 0 && (
              <div className="flex justify-between text-green-500"><span>Free seat reward</span><span>−{formatKs(quote.loyaltyDiscount)}</span></div>
            )}
            {quote && quote.promoDiscount > 0 && (
              <div className="flex justify-between text-green-500"><span>Promo {quote.promoCode}</span><span>−{formatKs(quote.promoDiscount)}</span></div>
            )}
            <div className="flex justify-between border-t border-border/50 pt-2 font-bold text-base">
              <span>Total</span><span>{formatKs(quote?.total ?? seatTotal + foodTotal)}</span>
            </div>
            {quoteQuery.isError && <p role="alert" className="text-destructive">{errorMessage(quoteQuery.error)}</p>}
          </Card>

          <p className="text-xs text-muted-foreground mb-2 text-center">
            You'll pay at UrBank (test bank). Your seats are held for 10 minutes while you pay.
          </p>
          <Button
            disabled={bookMutation.isPending}
            onClick={() => { setError(null); bookMutation.mutate(); }}
            className="w-full bg-gradient-accent hover:shadow-glow text-lg font-bold py-3"
          >
            {bookMutation.isPending ? "Booking…" : (quote?.total ?? seatTotal + foodTotal) > 0
              ? `Continue to payment · ${formatKs(quote?.total ?? seatTotal + foodTotal)}`
              : "Confirm free booking"}
          </Button>
        </div>
      </div>
    );
  }

  // ---- Step 2: seats ----------------------------------------------------------------

  return (
    <div className="min-h-screen bg-gradient-cinema">
      <div className="container mx-auto px-4 py-8 max-w-xl">
        {header}
        {movieInfo}
        {errorBox}

        <Card className="p-4 mb-6 bg-card/50 border-border/50">
          <p className="text-center text-foreground font-medium mb-4">Select your seats (up to {MAX_SEATS})</p>

          <div className="mb-6">
            <p className="text-center text-muted-foreground text-sm mb-2">SCREEN</p>
            <div className="bg-gradient-accent rounded-lg h-2 mb-4" />
          </div>

          {seatMapQuery.isLoading ? <Loading text="Loading seats…" /> :
            seatMapQuery.isError ? <LoadError error={seatMapQuery.error} onRetry={() => seatMapQuery.refetch()} /> : (
              <>
                <div className="flex justify-center gap-4 mb-4 flex-wrap">
                  {tierPrices.map(([tier, price]) => (
                    <div key={tier} className="text-center">
                      <div className={`w-6 h-6 ${tierSwatch[tier]} rounded border mx-auto mb-1`} />
                      <span className="text-xs text-muted-foreground">{formatKs(price)}</span>
                    </div>
                  ))}
                  <div className="text-center">
                    <div className="w-6 h-6 bg-muted rounded border mx-auto mb-1" />
                    <span className="text-xs text-muted-foreground">Taken</span>
                  </div>
                  <div className="text-center">
                    <div className="w-6 h-6 bg-primary rounded border mx-auto mb-1" />
                    <span className="text-xs text-muted-foreground">Yours</span>
                  </div>
                </div>

                <div className="space-y-1 mb-4 overflow-x-auto">
                  {rows.map(([row, seats]) => (
                    <div key={row} className="flex items-center justify-center gap-1 min-w-max mx-auto">
                      <span className="w-6 text-center text-xs font-bold text-muted-foreground">{row}</span>
                      {seats.map((seat) => {
                        const mine = selectedSeats.includes(seat.label);
                        const taken = seat.status === "BOOKED";
                        return (
                          <button
                            key={seat.label}
                            type="button"
                            onClick={() => toggleSeat(seat)}
                            disabled={taken}
                            aria-pressed={mine}
                            aria-label={`Seat ${seat.label}, ${seat.tier.toLowerCase()}, ${formatKs(seat.price)}${taken ? ", taken" : ""}`}
                            className={`w-7 h-7 rounded text-xs font-bold transition-colors ${
                              mine ? "bg-primary text-primary-foreground border-2 border-primary"
                                : taken ? "bg-muted text-muted-foreground cursor-not-allowed"
                                  : `${tierStyle[seat.tier]} text-gray-900 border border-border cursor-pointer`}`}
                          >
                            {seat.number}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </>
            )}
        </Card>

        {selectedSeats.length > 0 && (
          <Card className="p-4 mb-6 bg-card/50 border-border/50">
            <h4 className="font-bold text-foreground mb-2">Selected</h4>
            <div className="text-sm space-y-1">
              <div className="flex justify-between"><span>Seats</span><span>{selectedSeats.join(", ")}</span></div>
              <div className="flex justify-between"><span>Price</span><span className="font-bold">{formatKs(seatTotal)}</span></div>
            </div>
          </Card>
        )}

        <Button
          disabled={selectedSeats.length === 0}
          onClick={() => { setError(null); setStep("food"); }}
          className="w-full bg-gradient-accent hover:shadow-glow text-lg font-bold py-3"
        >
          NEXT
        </Button>
      </div>
    </div>
  );
};
