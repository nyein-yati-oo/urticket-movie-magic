import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { api, errorMessage, formatKs, type Pricing, type Seat, type SeatTier } from "@/lib/api";
import { LoadError, Loading } from "@/components/QueryState";

const TIERS: { key: keyof Pricing; tier: SeatTier; label: string; color: string }[] = [
  // Same colours as the customer seat picker on the booking page.
  { key: "premium", tier: "PREMIUM", label: "Premium", color: "bg-purple-300" },
  { key: "regular", tier: "REGULAR", label: "Regular", color: "bg-yellow-300" },
  { key: "economy", tier: "ECONOMY", label: "Economy", color: "bg-green-300" },
  { key: "basic", tier: "BASIC", label: "Basic", color: "bg-blue-300" },
];
const colorOf = (tier: SeatTier) => TIERS.find((t) => t.tier === tier)!.color;

export const TheaterSeatPricingPage = () => {
  const { theaterId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const back = () => navigate("/admin?tab=theaters");

  const theaterQuery = useQuery({ queryKey: ["theater", theaterId], queryFn: () => api.theaters.get(theaterId!), enabled: !!theaterId });
  const seatsQuery = useQuery({ queryKey: ["theater-seats", theaterId], queryFn: () => api.theaters.seats(theaterId!), enabled: !!theaterId });
  const theater = theaterQuery.data;

  const [pricing, setPricing] = useState<Record<keyof Pricing, string>>({ premium: "", regular: "", economy: "", basic: "" });
  useEffect(() => {
    if (theater) setPricing({
      premium: String(theater.pricing.premium), regular: String(theater.pricing.regular),
      economy: String(theater.pricing.economy), basic: String(theater.pricing.basic),
    });
  }, [theater]);

  const rows = useMemo(() => {
    const m = new Map<string, Seat[]>();
    (seatsQuery.data ?? []).forEach((s) => m.set(s.row, [...(m.get(s.row) ?? []), s]));
    return [...m.entries()];
  }, [seatsQuery.data]);

  const save = useMutation({
    mutationFn: () => api.theaters.updatePricing(theaterId!, {
      premium: Number(pricing.premium), regular: Number(pricing.regular),
      economy: Number(pricing.economy), basic: Number(pricing.basic),
    }),
    onSuccess: (t) => {
      toast({ title: "Pricing updated", description: `New prices saved for ${t.name}. They apply to new bookings.` });
      queryClient.invalidateQueries({ queryKey: ["theaters"] });
      queryClient.invalidateQueries({ queryKey: ["theater", theaterId] });
      queryClient.invalidateQueries({ queryKey: ["theater-seats", theaterId] });
      queryClient.invalidateQueries({ queryKey: ["seatmap"] });
    },
    onError: (e) => toast({ title: "Couldn't save prices", description: errorMessage(e), variant: "destructive" }),
  });

  if (theaterQuery.isLoading) return <div className="min-h-screen bg-background p-6"><Loading /></div>;
  if (theaterQuery.isError || !theater) {
    return (
      <div className="min-h-screen bg-background p-6 text-center">
        <LoadError error={theaterQuery.error ?? new Error("Theater not found")} />
        <Button onClick={back} className="mt-4 bg-gradient-accent hover:shadow-glow">Back to Admin</Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center mb-6">
          <button type="button" aria-label="Back" onClick={back} className="mr-4">
            <ArrowLeft className="w-6 h-6 text-foreground hover:text-primary" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-foreground">{theater.name} - Seat Pricing</h1>
            <p className="text-muted-foreground">{theater.location}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <Card className="p-6 bg-card/50 border-border/50">
              <h2 className="text-xl font-semibold text-foreground mb-4">Seat Layout</h2>
              <div className="mb-6">
                <div className="w-full h-3 bg-gradient-to-r from-orange-500 to-red-500 rounded-t-full mb-2" />
                <div className="text-center text-sm text-muted-foreground">SCREEN</div>
              </div>
              <div className="flex flex-wrap gap-4 mb-6 justify-center">
                {TIERS.map((t) => (
                  <div key={t.key} className="flex items-center gap-2">
                    <div className={`w-4 h-4 ${t.color} rounded`} />
                    <span className="text-sm">{t.label} - {formatKs(Number(pricing[t.key]))}</span>
                  </div>
                ))}
              </div>
              {seatsQuery.isLoading ? <Loading /> : (
                <div className="space-y-2 overflow-x-auto">
                  {rows.map(([row, seats]) => (
                    <div key={row} className="flex items-center justify-center gap-1 min-w-max mx-auto">
                      <div className="w-6 text-center text-sm font-medium text-foreground">{row}</div>
                      <div className="flex gap-1">
                        {seats.map((s) => (
                          <div key={s.label} className={`w-6 h-6 rounded ${colorOf(s.tier)}`} title={`${s.label} · ${s.tier.toLowerCase()}`} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-xs text-muted-foreground mt-4 text-center">
                To change which rows belong to which tier, edit the theater in the Theaters list.
              </p>
            </Card>
          </div>

          <div className="space-y-6">
            <Card className="p-6 bg-card/50 border-border/50">
              <h2 className="text-xl font-semibold text-foreground mb-4">Update Pricing</h2>
              <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-4">
                {TIERS.map((t) => (
                  <div key={t.key}>
                    <label htmlFor={`price-${t.key}`} className="text-sm font-medium text-foreground mb-2 block">{t.label} Seats</label>
                    <div className="flex items-center gap-2">
                      <div className={`w-4 h-4 ${t.color} rounded`} />
                      <Input
                        id={`price-${t.key}`}
                        type="number"
                        min={0}
                        step={500}
                        required
                        value={pricing[t.key]}
                        onChange={(e) => setPricing((p) => ({ ...p, [t.key]: e.target.value }))}
                        className="flex-1"
                      />
                      <span className="text-sm text-muted-foreground">KS</span>
                    </div>
                  </div>
                ))}
                <Button type="submit" disabled={save.isPending} className="w-full mt-2 bg-gradient-accent hover:shadow-glow">
                  {save.isPending ? "Saving…" : "Save Pricing Changes"}
                </Button>
              </form>
            </Card>

            <Card className="p-6 bg-card/50 border-border/50">
              <h3 className="text-lg font-semibold text-foreground mb-3">Theater Info</h3>
              <dl className="space-y-2 text-sm">
                <div><dt className="inline text-muted-foreground">Name:</dt><dd className="inline ml-2 text-foreground">{theater.name}</dd></div>
                <div><dt className="inline text-muted-foreground">Location:</dt><dd className="inline ml-2 text-foreground">{theater.location}</dd></div>
                <div><dt className="inline text-muted-foreground">Layout:</dt><dd className="inline ml-2 text-foreground">{theater.rowCount}×{theater.seatsPerRow} ({theater.capacity} seats)</dd></div>
                <div><dt className="inline text-muted-foreground">Status:</dt><dd className="inline ml-2"><Badge variant="default">{theater.status}</Badge></dd></div>
              </dl>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};
