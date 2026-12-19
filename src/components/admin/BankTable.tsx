import { useState } from "react";
import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { AlertTriangle, RotateCcw, Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { api, errorMessage, formatKs, type BankPaymentStatus } from "@/lib/api";
import { Empty, LoadError, Loading } from "@/components/QueryState";
import { ConfirmButton } from "@/components/admin/ConfirmButton";

const status: Record<BankPaymentStatus, { label: string; style: string }> = {
  PENDING: { label: "Waiting", style: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30" },
  SUCCEEDED: { label: "Paid", style: "bg-green-500/20 text-green-400 border-green-500/30" },
  REFUNDED: { label: "Refunded", style: "bg-blue-500/20 text-blue-400 border-blue-500/30" },
  CANCELLED: { label: "Cancelled", style: "bg-red-500/20 text-red-400 border-red-500/30" },
  EXPIRED: { label: "Expired", style: "bg-gray-500/20 text-gray-400 border-gray-500/30" },
};
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const PAGE_SIZE = 20;

/** The cinema's UrBank account: totals, every payment, and refunds. */
export const BankTable = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"" | BankPaymentStatus>("");
  const [page, setPage] = useState(0);

  const summary = useQuery({ queryKey: ["bank-admin", "summary"], queryFn: api.admin.bankSummary });
  const query = useQuery({
    queryKey: ["bank-admin", "payments", filter, q, page],
    queryFn: () => api.admin.bankPayments({ status: filter || undefined, q, page, size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  // Refunding cancels the booking, so the seats are released together with the money.
  const refund = useMutation({
    mutationFn: (bookingCode: string) => api.bookings.cancel(bookingCode),
    onSuccess: (b) => {
      toast({ title: "Refunded", description: `${formatKs(b.total)} returned for booking ${b.code}. Its seats are free again.` });
      ["bank-admin", "bookings", "admin"].forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
    },
    onError: (e) => toast({ title: "Couldn't refund", description: errorMessage(e), variant: "destructive" }),
  });

  const s = summary.data;
  const difference = s ? s.balance - (s.paid - s.refunded) : 0;
  const cards = s ? [
    { label: "Account balance", value: formatKs(s.balance), note: "Paid minus refunded" },
    { label: "Paid", value: formatKs(s.paid), note: count(s.paidCount, "payment") },
    { label: "Refunded", value: formatKs(s.refunded), note: count(s.refundedCount, "refund") },
    { label: "Waiting for payment", value: formatKs(s.pending), note: count(s.pendingCount, "booking") },
  ] : [];
  const data = query.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Bank</h1>
        <p className="text-sm text-muted-foreground">The cinema's UrBank account. Test mode: no real money.</p>
      </div>

      {summary.isError ? <LoadError error={summary.error} onRetry={() => summary.refetch()} /> : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {cards.map((c) => (
            <Card key={c.label} className="glass-card p-5">
              <p className="text-sm text-muted-foreground">{c.label}</p>
              <p className="text-2xl font-bold text-foreground mt-1">{c.value}</p>
              <p className="text-xs text-muted-foreground mt-1">{c.note}</p>
            </Card>
          ))}
        </div>
      )}
      {difference !== 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-4 text-sm text-foreground">
          <AlertTriangle className="w-5 h-5 text-yellow-400 shrink-0" aria-hidden />
          <p>The balance is {formatKs(Math.abs(difference))} {difference < 0 ? "lower" : "higher"} than paid minus refunded.
            Payments made before the overlapping-payments fix can cause this.</p>
        </div>
      )}

      <Card className="glass-card p-4">
        <form className="flex items-center gap-4 flex-wrap" onSubmit={(e) => { e.preventDefault(); setQ(typed.trim()); setPage(0); }}>
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
            <Input aria-label="Search payments" placeholder="Booking code, payer or movie..." value={typed}
              onChange={(e) => setTyped(e.target.value)} className="pl-10 bg-secondary/50 border-border/50" />
          </div>
          <Button type="submit" variant="outline">Search</Button>
          <select aria-label="Filter by status" value={filter}
            onChange={(e) => { setFilter(e.target.value as "" | BankPaymentStatus); setPage(0); }}
            className="h-10 rounded-md border border-border/50 bg-secondary/50 px-3 text-sm text-foreground">
            <option value="">All payments</option>
            {Object.entries(status).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </form>
      </Card>

      <Card className="glass-card">
        {query.isLoading ? <Loading /> :
          query.isError ? <LoadError error={query.error} onRetry={() => query.refetch()} /> :
          !data || data.items.length === 0 ? <Empty text="No payments found." /> : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border/50">
                    {["Created", "Booking", "For", "Payer", "Amount", "Status", ""].map((h) => (
                      <th key={h} className="text-left p-4 text-muted-foreground font-medium whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((p) => (
                    <tr key={p.reference} className="border-b border-border/30 hover:bg-secondary/30 transition-colors">
                      <td className="p-4 text-muted-foreground whitespace-nowrap">{when(p.createdAt)}</td>
                      <td className="p-4">
                        <div className="text-foreground font-mono">{p.bookingCode}</div>
                        <div className="text-xs text-muted-foreground font-mono">{p.reference}</div>
                      </td>
                      <td className="p-4 text-foreground">{p.description}</td>
                      <td className="p-4">
                        <div className="text-foreground">{p.payerName ?? "—"}</div>
                        <div className="text-xs text-muted-foreground">{p.payerAccountNo}</div>
                      </td>
                      <td className="p-4 text-foreground font-medium whitespace-nowrap">{formatKs(p.amount)}</td>
                      <td className="p-4 whitespace-nowrap">
                        <Badge className={`${status[p.status].style} border`}>{status[p.status].label}</Badge>
                        {p.refundedAt && <div className="text-xs text-muted-foreground mt-1">{when(p.refundedAt)}</div>}
                      </td>
                      <td className="p-4">
                        {p.status === "SUCCEEDED" && (
                          <ConfirmButton
                            title={`Refund booking ${p.bookingCode}?`}
                            description={`${formatKs(p.amount)} goes back to ${p.payerName}. The booking is cancelled and its seats are released. The customer isn't notified automatically.`}
                            confirmLabel="Refund and cancel booking"
                            onConfirm={() => refund.mutate(p.bookingCode)}
                            trigger={
                              <Button variant="ghost" size="sm" disabled={refund.isPending} aria-label={`Refund booking ${p.bookingCode}`}>
                                <RotateCcw className="w-4 h-4 mr-2" /> Refund
                              </Button>
                            }
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        <div className="flex items-center justify-between p-4 border-t border-border/50">
          <div className="text-sm text-muted-foreground">
            {data ? `Page ${data.page + 1} of ${Math.max(1, data.totalPages)} · ${count(data.totalItems, "payment")}` : ""}
          </div>
          <div className="flex items-center space-x-2">
            <Button variant="ghost" size="icon" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}>←</Button>
            <Button variant="ghost" size="icon" aria-label="Next page" disabled={!data || page >= data.totalPages - 1} onClick={() => setPage(page + 1)}>→</Button>
          </div>
        </div>
      </Card>
    </div>
  );
};
