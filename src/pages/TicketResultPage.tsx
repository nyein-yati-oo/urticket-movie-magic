import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { TicketQr } from "@/components/tickets/TicketQr";
import { LoginForm } from "@/components/auth/LoginForm";
import { LoadError, Loading } from "@/components/QueryState";
import { useAuth } from "@/hooks/use-auth";
import { useCountdown, mmss } from "@/hooks/use-countdown";
import { api, formatDate, formatKs, formatTime } from "@/lib/api";

/** Where UrBank sends the customer back to: /tickets/:code. Shows the result of the payment. */
export const TicketResultPage = () => {
  const { code = "" } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, loading } = useAuth();
  const query = useQuery({
    queryKey: ["bookings", "one", code],
    queryFn: () => api.bookings.get(code),
    enabled: isAuthenticated && !!code,
    // While waiting for payment, check every few seconds (e.g. paid on another device).
    refetchInterval: (q) => (q.state.data?.status === "PENDING_PAYMENT" ? 4000 : false),
  });
  const b = query.data;
  const left = useCountdown(b?.status === "PENDING_PAYMENT" ? b.holdExpiresAt : null);

  if (loading) return <div className="min-h-screen bg-gradient-cinema" />;
  if (!isAuthenticated) return <LoginForm onClose={() => navigate("/")} />;

  const goHome = () => navigate("/");
  const goProfile = () => navigate("/?page=profile");

  return (
    <div className="min-h-screen bg-gradient-cinema">
      <div className="container mx-auto px-4 py-10 max-w-md space-y-6">
        {query.isLoading ? <Loading /> :
          query.isError || !b ? <LoadError error={query.error} onRetry={() => query.refetch()} /> : (
            <>
              {b.status === "CONFIRMED" && (
                <>
                  <div className="text-center space-y-2">
                    <CheckCircle2 className="w-14 h-14 text-green-500 mx-auto" aria-hidden />
                    <h1 className="text-2xl font-bold text-foreground">Payment received, enjoy the movie!</h1>
                    <p className="text-muted-foreground">Show this QR code at the cinema door. We've also emailed it to {b.customerEmail}.</p>
                  </div>
                  <div className="flex justify-center"><TicketQr code={b.code} size={200} /></div>
                </>
              )}
              {b.status === "PENDING_PAYMENT" && (
                <div className="text-center space-y-3">
                  <Clock className="w-14 h-14 text-yellow-400 mx-auto" aria-hidden />
                  <h1 className="text-2xl font-bold text-foreground">Waiting for payment</h1>
                  <p className="text-muted-foreground">
                    Your seats are held for <span className="font-mono text-foreground">{mmss(left)}</span>. Pay at UrBank to get your ticket.
                  </p>
                  {b.paymentReference && left > 0 && (
                    <Button className="w-full bg-gradient-accent" onClick={() => navigate(`/bank/pay/${b.paymentReference}`)}>
                      Pay {formatKs(b.total)} at UrBank
                    </Button>
                  )}
                </div>
              )}
              {(b.status === "CANCELLED" || b.status === "EXPIRED") && (
                <div className="text-center space-y-2">
                  <XCircle className="w-14 h-14 text-muted-foreground mx-auto" aria-hidden />
                  <h1 className="text-2xl font-bold text-foreground">
                    {b.status === "EXPIRED" ? "Time ran out" : "Booking cancelled"}
                  </h1>
                  <p className="text-muted-foreground">
                    {b.paymentStatus === "REFUNDED" ? `${formatKs(b.total)} was refunded to your UrBank account.`
                      : "No money was taken. The seats have been released."}
                  </p>
                </div>
              )}

              <Card className="p-4 bg-card/50 border-border/50 text-sm space-y-2">
                <div className="flex justify-between"><span>Booking</span><span className="font-mono">{b.code}</span></div>
                <div className="flex justify-between"><span>Movie</span><span className="font-medium">{b.movieTitle}</span></div>
                <div className="flex justify-between"><span>Cinema</span><span>{b.theaterName}</span></div>
                <div className="flex justify-between"><span>When</span><span>{formatDate(b.startsAt)} · {formatTime(b.startsAt)}</span></div>
                <div className="flex justify-between"><span>Seats</span><span>{b.seats.map((s) => s.label).join(", ")}</span></div>
                {b.food.length > 0 && (
                  <div className="flex justify-between gap-4"><span>Food</span>
                    <span className="text-right">{b.food.map((f) => `${f.quantity}× ${f.name}`).join(", ")}</span></div>
                )}
                {b.discountTotal > 0 && (
                  <div className="flex justify-between text-green-500"><span>Discount</span><span>−{formatKs(b.discountTotal)}</span></div>
                )}
                <div className="flex justify-between border-t border-border/50 pt-2 font-bold">
                  <span>Total</span><span>{formatKs(b.total)}</span>
                </div>
              </Card>
              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={goHome}>Home</Button>
                <Button className="flex-1 bg-gradient-accent" onClick={goProfile}>My bookings</Button>
              </div>
            </>
          )}
      </div>
    </div>
  );
};
