import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowDownLeft, ArrowUpRight, KeyRound, LogOut, Plus, RotateCcw, Send } from "lucide-react";
import { BankShell, DemoAccounts, PinPad, ks } from "@/components/bank/BankShell";
import { BankError, ChangePinForm, OpenAccountForm, TransferForm, fieldClass, primaryButton } from "@/components/bank/BankForms";
import { useBankTestMode } from "@/hooks/use-bank-test-mode";
import { api, errorMessage, type BankAccount, type BankTransaction } from "@/lib/api";

const txIcon = (t: BankTransaction) =>
  t.type === "REFUND" ? <RotateCcw className="w-4 h-4" aria-hidden />
    : t.amount < 0 ? <ArrowUpRight className="w-4 h-4" aria-hidden /> : <ArrowDownLeft className="w-4 h-4" aria-hidden />;

const txLabel: Record<BankTransaction["type"], string> = {
  PAYMENT: "Payment", RECEIVED: "Received", REFUND: "Refund", TOP_UP: "Top-up",
  TRANSFER_OUT: "Sent", TRANSFER_IN: "Received",
};

const cardButton =
  "flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 px-4 py-2 text-sm font-semibold disabled:opacity-50";

/**
 * UrBank online banking (TEST MODE): log in with phone + PIN to see the balance and statement,
 * send money, change the PIN and add pretend money. /bank?open=1 starts at "Open an account".
 * The PIN is kept only in this page's memory, never saved.
 */
export const BankAccountPage = () => {
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [account, setAccount] = useState<BankAccount | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const testMode = useBankTestMode();
  const [params] = useSearchParams();
  const [opening, setOpening] = useState(params.get("open") === "1");
  const [panel, setPanel] = useState<"transfer" | "pin" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const run = async (fn: () => Promise<BankAccount>) => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      setAccount(await fn());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const logout = () => { setAccount(null); setPin(""); setError(null); setPanel(null); setMessage(null); };
  const openPanel = (p: "transfer" | "pin") => { setPanel(p); setMessage(null); setError(null); };

  if (!account && opening) {
    return (
      <BankShell subtitle="Online banking">
        <OpenAccountForm
          onBack={() => setOpening(false)}
          onOpened={(a, newPhone, newPin) => {
            setPhone(newPhone); setPin(newPin); setAccount(a); setOpening(false);
            setMessage("Your account is open." + (testMode ? " Add test money to start paying." : ""));
          }} />
      </BankShell>
    );
  }

  if (!account) {
    return (
      <BankShell subtitle="Online banking">
        <form className="bg-white rounded-2xl shadow-sm p-5 space-y-4"
          onSubmit={(e) => { e.preventDefault(); void run(() => api.bank.account(phone, pin)); }}>
          <h1 className="text-xl font-bold">Log in to UrBank</h1>
          <div>
            <label htmlFor="acc-phone" className="block text-sm font-medium text-slate-700 mb-1">Phone number</label>
            <input id="acc-phone" type="tel" inputMode="tel" autoComplete="off" required value={phone}
              onChange={(e) => setPhone(e.target.value)} placeholder="09xxxxxxxxx"
              className={fieldClass} />
          </div>
          <PinPad id="acc-pin" value={pin} onChange={setPin} />
          <BankError>{error}</BankError>
          <button type="submit" disabled={busy || pin.length !== 6 || !phone.trim()} className={primaryButton}>
            {busy ? "Logging in…" : "Log in"}
          </button>
          <p className="text-center text-sm text-slate-600">
            New here?{" "}
            <button type="button" onClick={() => { setError(null); setPin(""); setOpening(true); }} className="text-teal-700 font-semibold hover:underline">
              Open an account
            </button>
          </p>
        </form>
        <div className="mt-4"><DemoAccounts onPick={setPhone} /></div>
      </BankShell>
    );
  }

  return (
    <BankShell subtitle="Online banking">
      <div className="space-y-4">
        <section className="rounded-2xl bg-gradient-to-br from-teal-700 to-emerald-600 text-white p-5 shadow-sm" aria-labelledby="bal">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-white/80 text-sm">{account.holderName}</p>
              <p className="font-mono text-sm text-white/80">{account.accountNo}</p>
            </div>
            <button type="button" onClick={logout} className="flex items-center gap-1 text-sm text-white/90 hover:text-white">
              <LogOut className="w-4 h-4" aria-hidden /> Log out
            </button>
          </div>
          <p id="bal" className="mt-4 text-white/80 text-sm">Available balance</p>
          <p className="text-4xl font-extrabold tracking-tight" aria-live="polite">{ks(account.balance)}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => openPanel("transfer")} className={cardButton}>
              <Send className="w-4 h-4" aria-hidden /> Send money
            </button>
            <button type="button" disabled={busy} onClick={() => openPanel("pin")} className={cardButton}>
              <KeyRound className="w-4 h-4" aria-hidden /> Change PIN
            </button>
            {testMode && (
              <button type="button" disabled={busy} onClick={() => void run(() => api.bank.topUp(phone, pin, 100000))} className={cardButton}>
                <Plus className="w-4 h-4" aria-hidden /> Add 100,000 KS test money
              </button>
            )}
          </div>
        </section>
        <div role="status">
          {message && <p className="rounded-lg bg-emerald-50 text-emerald-800 text-sm p-3">{message}</p>}
        </div>
        <BankError>{error}</BankError>
        {panel === "transfer" && (
          <TransferForm phone={phone} pin={pin} balance={account.balance} onCancel={() => setPanel(null)}
            onDone={(a, text) => { setAccount(a); setPanel(null); setMessage(text); }} />
        )}
        {panel === "pin" && (
          <ChangePinForm phone={phone} pin={pin} onCancel={() => setPanel(null)}
            onChanged={(newPin) => { setPin(newPin); setPanel(null); setMessage("Your PIN was changed."); }} />
        )}

        <section className="bg-white rounded-2xl shadow-sm" aria-labelledby="tx-heading">
          <h2 id="tx-heading" className="px-5 pt-4 pb-2 font-semibold">Recent transactions</h2>
          {account.transactions.length === 0 ? (
            <p className="px-5 pb-5 text-slate-500">No transactions yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {account.transactions.map((t) => (
                <li key={t.reference} className="px-5 py-3 flex items-center gap-3">
                  <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                    t.amount < 0 ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-700"}`}>{txIcon(t)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium break-words">{t.description}</p>
                    <p className="text-xs text-slate-500">{txLabel[t.type]} · {new Date(t.createdAt).toLocaleString("en-GB")} · <span className="font-mono">{t.reference}</span></p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`font-semibold ${t.amount < 0 ? "text-red-600" : "text-emerald-700"}`}>
                      {t.amount < 0 ? "−" : "+"}{ks(Math.abs(t.amount))}
                    </p>
                    <p className="text-xs text-slate-500">{ks(t.balanceAfter)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </BankShell>
  );
};
