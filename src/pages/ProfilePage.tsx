import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { User, Calendar, MapPin, Trash2, QrCode, Gift } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { TicketQr } from "@/components/tickets/TicketQr";
import { useNavigate } from "react-router-dom";
import { useCountdown, mmss } from "@/hooks/use-countdown";

/** For a booking still waiting for payment: go to UrBank, with the time left. */
const PayNowButton = ({ booking }: { booking: Booking }) => {
  const navigate = useNavigate();
  const left = useCountdown(booking.holdExpiresAt);
  if (left === 0 || !booking.paymentReference) {
    return <Badge className="bg-yellow-600 text-white">Releasing seats…</Badge>;
  }
  return (
    <Button size="sm" className="bg-yellow-500 text-black hover:bg-yellow-400" onClick={() => navigate(`/bank/pay/${booking.paymentReference}`)}>
      Pay now · {mmss(left)}
    </Button>
  );
};
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { api, errorMessage, formatDate, formatKs, formatTime, type Booking } from "@/lib/api";
import { Empty, LoadError, Loading } from "@/components/QueryState";

interface ProfilePageProps {
  onPageChange?: (page: string, movieId?: string) => void;
}

const BookingCard = ({ booking, onCancel, cancelling }: { booking: Booking; onCancel?: () => void; cancelling?: boolean }) => (
  <Card className={`bg-card/50 border-border/50 p-6 ${onCancel ? "" : "opacity-80"}`}>
    <div className="flex justify-between items-start mb-4 gap-4">
      <div>
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="text-lg font-semibold text-white">{booking.movieTitle}</h3>
          <span className="font-mono text-sm text-primary">{booking.code}</span>
        </div>
        <div className="flex items-center gap-4 text-muted-foreground mt-2 flex-wrap">
          <div className="flex items-center gap-1">
            <Calendar className="w-4 h-4" />
            <span>{formatDate(booking.startsAt)} at {formatTime(booking.startsAt)}</span>
          </div>
          <div className="flex items-center gap-1">
            <MapPin className="w-4 h-4" />
            <span>{booking.theaterName}</span>
          </div>
        </div>
      </div>
      {onCancel ? (
        <div className="flex gap-2 shrink-0">
        {booking.status === "PENDING_PAYMENT" ? <PayNowButton booking={booking} /> : (
        <Dialog>
          <DialogTrigger asChild>
            <Button size="sm" className="bg-gradient-accent"><QrCode className="w-4 h-4 mr-1" />Show ticket</Button>
          </DialogTrigger>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>{booking.movieTitle}</DialogTitle>
              <DialogDescription>
                {booking.theaterName} · {formatDate(booking.startsAt)} {formatTime(booking.startsAt)} · Seats {booking.seats.map((s) => s.label).join(", ")}
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-center py-2"><TicketQr code={booking.code} size={240} /></div>
            <p className="text-xs text-center text-muted-foreground">Show this at the cinema door. Turn your screen brightness up.</p>
          </DialogContent>
        </Dialog>
        )}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" size="sm" disabled={cancelling}>
              <Trash2 className="w-4 h-4 mr-1" />
              {cancelling ? "Cancelling…" : "Cancel"}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel booking {booking.code}?</AlertDialogTitle>
              <AlertDialogDescription>
                Your seats ({booking.seats.map((s) => s.label).join(", ")}) will be released
                {booking.paymentStatus === "PAID" ? ` and ${formatKs(booking.total)} will be refunded to your UrBank account` : " (nothing has been paid yet)"}.
                {" "}This can't be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep booking</AlertDialogCancel>
              <AlertDialogAction onClick={onCancel}>Cancel booking</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        </div>
      ) : (
        <Badge className={booking.status === "CANCELLED" || booking.status === "EXPIRED" ? "bg-destructive text-white" : "bg-green-600 text-white"}>
          {booking.status === "EXPIRED" ? "Not paid (expired)"
            : booking.status === "CANCELLED" ? (booking.paymentStatus === "REFUNDED" ? "Cancelled · refunded" : "Cancelled")
            : booking.checkedInAt ? "Watched" : "Completed"}
        </Badge>
      )}
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div>
        <p className="text-sm text-muted-foreground">Seats</p>
        <div className="flex gap-1 mt-1 flex-wrap">
          {booking.seats.map((seat) => (
            <Badge key={seat.label} variant="outline" className="text-white border-white/20">{seat.label}</Badge>
          ))}
        </div>
      </div>
      <div>
        <p className="text-sm text-muted-foreground">Food & Beverage</p>
        <div className="mt-1">
          {booking.food.length > 0 ? booking.food.map((item) => (
            <div key={item.foodId} className="text-sm text-white">
              {item.quantity}× {item.name} · {formatKs(item.unitPrice * item.quantity)}
            </div>
          )) : <span className="text-sm text-muted-foreground">No food items</span>}
        </div>
      </div>
    </div>

    {booking.discountTotal > 0 && (
      <div className="mt-4 flex justify-between items-center text-sm text-green-500">
        <span>Discount{booking.promoCode ? ` (${booking.promoCode})` : ""}{booking.loyaltyRewardUsed ? " · free seat reward" : ""}</span>
        <span>−{formatKs(booking.discountTotal)}</span>
      </div>
    )}
    <div className="mt-4 pt-4 border-t border-border/50 flex justify-between items-center">
      <span className="text-muted-foreground">Total Amount</span>
      <span className="text-lg font-semibold text-accent">{formatKs(booking.total)}</span>
    </div>
  </Card>
);

export const ProfilePage = ({ onPageChange }: ProfilePageProps) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["bookings", "mine"], queryFn: api.bookings.mine });
  const loyalty = useQuery({ queryKey: ["loyalty"], queryFn: api.auth.loyalty });

  const cancel = useMutation({
    mutationFn: (code: string) => api.bookings.cancel(code),
    onSuccess: (b) => {
      toast({ title: "Booking cancelled", description: `${b.code} has been cancelled.` });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["seatmap"] });
      queryClient.invalidateQueries({ queryKey: ["loyalty"] });
    },
    onError: (e) => toast({ title: "Couldn't cancel", description: errorMessage(e), variant: "destructive" }),
  });

  const now = Date.now();
  const all = query.data ?? [];
  const upcoming = all.filter((b) => (b.status === "CONFIRMED" || b.status === "PENDING_PAYMENT")
    && new Date(b.startsAt).getTime() > now);
  const history = all.filter((b) => !upcoming.includes(b));

  const list = (items: Booking[], canCancel: boolean, emptyText: string) =>
    query.isLoading ? <Loading /> :
      query.isError ? <LoadError error={query.error} onRetry={() => query.refetch()} /> :
      items.length === 0 ? <Empty text={emptyText} /> : (
        <div className="space-y-4">
          {items.map((b) => (
            <BookingCard
              key={b.id}
              booking={b}
              onCancel={canCancel ? () => cancel.mutate(b.code) : undefined}
              cancelling={cancel.isPending && cancel.variables === b.code}
            />
          ))}
        </div>
      );

  return (
    <div className="min-h-screen bg-gradient-cinema">
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto">
          <h1 className="text-3xl font-bold text-white mb-8">My Profile</h1>

          {loyalty.data && (
            <Card className="bg-card/50 border-border/50 p-6 mb-8">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h2 className="text-lg font-semibold text-white flex items-center gap-2"><Gift className="w-5 h-5 text-primary" /> Watch 5, get 1 free</h2>
                  <p className="text-sm text-muted-foreground">
                    {loyalty.data.rewardsAvailable > 0
                      ? `You have ${loyalty.data.rewardsAvailable} free seat${loyalty.data.rewardsAvailable > 1 ? "s" : ""} to use at checkout!`
                      : `${loyalty.data.stampsPerReward - loyalty.data.stampsTowardNext} more movie${loyalty.data.stampsPerReward - loyalty.data.stampsTowardNext > 1 ? "s" : ""} until your next free seat.`}
                  </p>
                </div>
                <div className="flex gap-2" aria-label={`${loyalty.data.stampsTowardNext} of ${loyalty.data.stampsPerReward} stamps`}>
                  {Array.from({ length: loyalty.data.stampsPerReward }, (_, i) => (
                    <div key={i} aria-hidden className={`w-9 h-9 rounded-full border-2 flex items-center justify-center text-lg ${
                      i < loyalty.data!.stampsTowardNext ? "bg-primary border-primary" : "border-border/70"}`}>
                      {i < loyalty.data!.stampsTowardNext ? "🎬" : ""}
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          )}

          <Tabs defaultValue="bookings" className="w-full">
            <TabsList className="grid w-full grid-cols-3 bg-card/50 border-border/50">
              <TabsTrigger value="bookings" className="text-white data-[state=active]:bg-primary">Bookings</TabsTrigger>
              <TabsTrigger value="history" className="text-white data-[state=active]:bg-primary">History</TabsTrigger>
              <TabsTrigger value="profile" className="text-white data-[state=active]:bg-primary">Profile Info</TabsTrigger>
            </TabsList>

            <TabsContent value="bookings" className="mt-6">
              <h2 className="text-xl font-semibold text-white mb-4">Upcoming Bookings</h2>
              {list(upcoming, true, "No upcoming bookings yet.")}
            </TabsContent>

            <TabsContent value="history" className="mt-6">
              <h2 className="text-xl font-semibold text-white mb-4">Booking History</h2>
              {list(history, false, "No past bookings.")}
            </TabsContent>

            <TabsContent value="profile" className="mt-6">
              <Card className="bg-card/50 border-border/50 p-6">
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center">
                    <User className="w-8 h-8 text-primary" />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold text-white">{user?.username}</h2>
                    <p className="text-muted-foreground">{user?.email}</p>
                  </div>
                </div>
                <dl className="space-y-4">
                  <div>
                    <dt className="text-sm font-medium text-muted-foreground">Name</dt>
                    <dd className="text-white">{user?.username}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-muted-foreground">Email</dt>
                    <dd className="text-white">{user?.email}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-muted-foreground">Phone</dt>
                    <dd className="text-white">{user?.phone || "—"}</dd>
                  </div>
                </dl>
                <Button className="mt-6 bg-gradient-accent hover:shadow-glow" onClick={() => onPageChange?.("edit-profile")}>
                  Edit Profile
                </Button>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
};
