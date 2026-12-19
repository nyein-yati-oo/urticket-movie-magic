import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, XCircle, Store } from "lucide-react";
import { BankShell, DemoAccounts, PinPad, ks } from "@/components/bank/BankShell";
import { useCountdown, mmss } from "@/hooks/use-countdown";
import { api, errorMessage, type BankPayResult } from "@/lib/api";

/** UrBank checkout: /bank/pay/:reference. The customer approves with phone + PIN. */
export const BankPayPage = () => {
  const { reference = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["bank-payment", reference], queryFn: () => api.bank.payment(reference), retry: false });
  const payment = query.data;
  const left = useCountdown(payment?.status === "PENDING" ? payment.expiresAt : null);

  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BankPayResult | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const backToShop = () => navigate(`/tickets/${payment?.merchantReference ?? ""}`);

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const r = await api.bank.pay(reference, phone, pin);
      setResult(r);
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
    } catch (err) {
      setError(errorMessage(err));
      setPin("");
      query.refetch(); // it may have expired or been paid meanwhile
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    setBusy(true);
    try {
      await api.bank.cancel(reference);
      backToShop();
    } catch (err) {
      setError(errorMessage(err));
      query.refetch();
    } finally {
      setBusy(false);
    }
  };

  if (query.isLoading) {
    return <BankShell><p role="status" className="text-center text-slate-500 py-12">Loading payment…</p></BankShell>;
  }
  if (query.isError || !payment) {
    return (
      <BankShell>
        <div className="bg-white rounded-2xl shadow-sm p-6 text-center space-y-2">
          <XCircle className="w-12 h-12 text-red-500 mx-auto" aria-hidden />
          <h1 className="text-xl font-bold">Payment not found</h1>
          <p className="text-slate-600">{errorMessage(query.error)}</p>
        </div>
      </BankShell>
    );
  }

  // ---- receipt after paying ----
  if (result) {
    return (
      <BankShell>
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          <div className="bg-emerald-50 p-6 text-center space-y-2">
            <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto" aria-hidden />
            <h1 className="text-2xl font-bold">Payment successful</h1>
            <p className="text-3xl font-extrabold text-emerald-700">{ks(result.amount)}</p>
          </div>
          <dl className="p-6 grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-slate-500">Paid to</dt><dd className="text-right font-medium">{payment.merchantName}</dd>
            <dt className="text-slate-500">For</dt><dd className="text-right">{payment.description}</dd>
            <dt className="text-slate-500">From</dt><dd className="text-right">{result.payerName} · {result.accountNo}</dd>
            <dt className="text-slate-500">Transaction ID</dt><dd className="text-right font-mono">{result.transactionReference}</dd>
            <dt className="text-slate-500">Date</dt><dd className="text-right">{new Date(result.paidAt).toLocaleString("en-GB")}</dd>
            <dt className="text-slate-500">New balance</dt><dd className="text-right font-semibold">{ks(result.balanceAfter)}</dd>
          </dl>
          <div className="p-6 pt-0">
            <button type="button" onClick={backToShop}
              className="w-full py-3 rounded-xl bg-teal-700 text-white font-semibold hover:bg-teal-800">
              Return to UrTicket
            </button>
          </div>
        </div>
      </BankShell>
    );
  }

  // ---- payment no longer payable ----
  const expired = payment.status === "PENDING" && left === 0;
  if (payment.status !== "PENDING" || expired) {
    const text = {
      SUCCEEDED: ["Already paid", "This payment has already been made."],
      REFUNDED: ["Refunded", "This payment was refunded."],
      CANCELLED: ["Payment cancelled", "No money was taken."],
      EXPIRED: ["Time ran out", "The 10 minutes to pay have passed. No money was taken and the seats were released."],
      PENDING: ["Time ran out", "The 10 minutes to pay have passed. No money was taken and the seats were released."],
    }[expired ? "EXPIRED" : payment.status];
    return (
      <BankShell>
        <div className="bg-white rounded-2xl shadow-sm p-6 text-center space-y-3">
          {payment.status === "SUCCEEDED"
            ? <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" aria-hidden />
            : <XCircle className="w-12 h-12 text-slate-400 mx-auto" aria-hidden />}
          <h1 className="text-xl font-bold">{text[0]}</h1>
          <p className="text-slate-600">{text[1]}</p>
          <button type="button" onClick={backToShop} className="w-full py-3 rounded-xl bg-teal-700 text-white font-semibold hover:bg-teal-800">
            Return to UrTicket
          </button>
        </div>
      </BankShell>
    );
  }

  // ---- checkout ----
  const urgent = left < 120;
  return (
    <BankShell>
      <div className="space-y-4">
        <section className="bg-white rounded-2xl shadow-sm p-5" aria-labelledby="pay-heading">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-full bg-violet-100 text-violet-700 flex items-center justify-center"><Store className="w-5 h-5" aria-hidden /></span>
            <div>
              <h1 id="pay-heading" className="font-semibold">Pay {payment.merchantName}</h1>
              <p className="text-sm text-slate-500">{payment.description}</p>
            </div>
          </div>
          <p className="mt-4 text-4xl font-extrabold tracking-tight">{ks(payment.amount)}</p>
          <div className={`mt-3 flex items-center gap-2 text-sm ${urgent ? "text-red-600 font-semibold" : "text-slate-600"}`} aria-live={urgent ? "polite" : "off"}>
            <Clock className="w-4 h-4" aria-hidden />
            <span>Your seats are held for <span className="font-mono">{mmss(left)}</span></span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-slate-200 overflow-hidden" aria-hidden>
            <div className={`h-full ${urgent ? "bg-red-500" : "bg-teal-600"} transition-all`} style={{ width: `${Math.min(100, (left / 600) * 100)}%` }} />
          </div>
        </section>

        <form onSubmit={pay} className="bg-white rounded-2xl shadow-sm p-5 space-y-4">
          <div>
            <label htmlFor="bank-phone" className="block text-sm font-medium text-slate-700 mb-1">UrBank phone number</label>
            <input id="bank-phone" type="tel" inputMode="tel" autoComplete="off" required value={phone}
              onChange={(e) => setPhone(e.target.value)} placeholder="09xxxxxxxxx"
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-lg focus:outline-none focus:ring-2 focus:ring-teal-600" />
          </div>
          <PinPad value={pin} onChange={setPin} />
          {error && <p role="alert" className="rounded-lg bg-red-50 text-red-700 text-sm p-3">{error}</p>}
          <button type="submit" disabled={busy || pin.length !== 6 || !phone.trim()}
            className="w-full py-3.5 rounded-xl bg-teal-700 text-white text-lg font-bold hover:bg-teal-800 disabled:opacity-50">
            {busy ? "Processing…" : `Pay ${ks(payment.amount)}`}
          </button>
          {confirmCancel ? (
            <div className="rounded-xl bg-slate-50 p-3 text-sm space-y-2" role="alertdialog" aria-label="Cancel payment?">
              <p>Cancel this payment? Your seats will be released and no money will be taken.</p>
              <div className="flex gap-2">
                <button type="button" onClick={cancel} disabled={busy} className="flex-1 py-2 rounded-lg bg-red-600 text-white font-semibold">Yes, cancel</button>
                <button type="button" onClick={() => setConfirmCancel(false)} className="flex-1 py-2 rounded-lg border border-slate-300">Keep paying</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmCancel(true)} className="w-full py-2 text-slate-600 hover:text-slate-900 text-sm">
              Cancel payment and return to UrTicket
            </button>
          )}
        </form>

        <p className="text-center text-sm text-slate-600">
          No UrBank account? <a href="/bank?open=1" target="_blank" rel="noopener" className="text-teal-700 font-semibold hover:underline">Open one in a new tab</a>
        </p>
        <DemoAccounts onPick={setPhone} />
        <p className="text-center text-xs text-slate-500">Payment reference <span className="font-mono">{payment.reference}</span></p>
      </div>
    </BankShell>
  );
};
