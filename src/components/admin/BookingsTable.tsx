import { useState } from "react";
import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, XCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { api, errorMessage, formatDate, formatKs, formatTime, type Booking } from "@/lib/api";
import { Empty, LoadError, Loading } from "@/components/QueryState";
import { ConfirmButton } from "@/components/admin/ConfirmButton";

const statusStyle: Record<Booking["status"], string> = {
  PENDING_PAYMENT: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
  CONFIRMED: "bg-green-500/20 text-green-400 border-green-500/30",
  CANCELLED: "bg-red-500/20 text-red-400 border-red-500/30",
  EXPIRED: "bg-gray-500/20 text-gray-400 border-gray-500/30",
};
const paymentStyle: Record<Booking["paymentStatus"], string> = {
  PAID: "bg-green-500/20 text-green-400 border-green-500/30",
  PENDING: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
  REFUNDED: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  VOIDED: "bg-gray-500/20 text-gray-400 border-gray-500/30",
};
const title = (s: string) => s === "PENDING_PAYMENT" ? "Awaiting payment" : s.charAt(0) + s.slice(1).toLowerCase();

const PAGE_SIZE = 20;

export const BookingsTable = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | Booking["status"]>("");
  const [page, setPage] = useState(0);

  const query = useQuery({
    queryKey: ["bookings", "admin", statusFilter, page],
    queryFn: () => api.bookings.all({ status: statusFilter || undefined, page, size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  const cancel = useMutation({
    mutationFn: (code: string) => api.bookings.cancel(code),
    onSuccess: (b) => {
      toast({ title: "Booking cancelled", description: `${b.code} was cancelled and its seats released.` });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (e) => toast({ title: "Couldn't cancel", description: errorMessage(e), variant: "destructive" }),
  });

  const data = query.data;
  // Search filters the current page (customer, email, code or movie).
  const rows = (data?.items ?? []).filter((b) =>
    `${b.code} ${b.customerName} ${b.customerEmail} ${b.movieTitle}`.toLowerCase().includes(searchTerm.toLowerCase()));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-foreground">Bookings</h1>

      <Card className="glass-card p-4">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
            <Input
              aria-label="Search bookings"
              placeholder="Search by code, customer or movie..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 bg-secondary/50 border-border/50"
            />
          </div>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value as "" | Booking["status"]); setPage(0); }}
            className="h-10 rounded-md border border-border/50 bg-secondary/50 px-3 text-sm text-foreground"
          >
            <option value="">All bookings</option>
            <option value="PENDING_PAYMENT">Awaiting payment</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="EXPIRED">Expired (not paid)</option>
          </select>
        </div>
      </Card>

      <Card className="glass-card">
        {query.isLoading ? <Loading /> :
          query.isError ? <LoadError error={query.error} onRetry={() => query.refetch()} /> :
          rows.length === 0 ? <Empty text="No bookings found." /> : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border/50">
                    {["Booking ID", "Customer", "Movie", "Theater", "Date & Time", "Seats", "Total", "Status", "Payment", ""].map((h) => (
                      <th key={h} className="text-left p-4 text-muted-foreground font-medium whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((b) => (
                    <tr key={b.id} className="border-b border-border/30 hover:bg-secondary/30 transition-colors">
                      <td className="p-4 font-mono text-sm text-foreground">{b.code}</td>
                      <td className="p-4">
                        <div className="text-foreground">{b.customerName}</div>
                        <div className="text-xs text-muted-foreground">{b.customerEmail}</div>
                      </td>
                      <td className="p-4 text-foreground">{b.movieTitle}</td>
                      <td className="p-4 text-muted-foreground">{b.theaterName}</td>
                      <td className="p-4 text-muted-foreground whitespace-nowrap">{formatDate(b.startsAt)}<br />{formatTime(b.startsAt)}</td>
                      <td className="p-4 text-muted-foreground">{b.seats.map((s) => s.label).join(", ")}</td>
                      <td className="p-4 text-foreground font-medium whitespace-nowrap">
                        {formatKs(b.total)}
                        {b.discountTotal > 0 && <div className="text-xs text-green-500">−{formatKs(b.discountTotal)}{b.promoCode ? ` ${b.promoCode}` : ""}{b.loyaltyRewardUsed ? " free seat" : ""}</div>}
                      </td>
                      <td className="p-4">
                        <Badge className={`${statusStyle[b.status]} border`}>{title(b.status)}</Badge>
                        {b.checkedInAt && <Badge className="ml-1 bg-blue-500/20 text-blue-400 border border-blue-500/30">Checked in</Badge>}
                      </td>
                      <td className="p-4"><Badge className={`${paymentStyle[b.paymentStatus]} border`}>{title(b.paymentStatus)}</Badge></td>
                      <td className="p-4">
                        {(b.status === "CONFIRMED" || b.status === "PENDING_PAYMENT") && !b.checkedInAt && (
                          <ConfirmButton
                            title={`Cancel booking ${b.code}?`}
                            description={`${b.customerName}'s seats ${b.seats.map((s) => s.label).join(", ")} will be released${b.paymentStatus === "PAID" ? ` and ${formatKs(b.total)} refunded to their UrBank account` : " (not paid yet)"}. The customer isn't notified automatically.`}
                            confirmLabel="Cancel booking"
                            onConfirm={() => cancel.mutate(b.code)}
                            trigger={
                              <Button variant="ghost" size="icon" aria-label={`Cancel booking ${b.code}`} className="text-muted-foreground hover:text-destructive">
                                <XCircle className="w-4 h-4" />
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
            {data ? `Page ${data.page + 1} of ${Math.max(1, data.totalPages)} · ${data.totalItems} bookings` : ""}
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
