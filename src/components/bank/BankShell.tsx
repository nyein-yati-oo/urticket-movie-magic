import { type ReactNode } from "react";
import { Landmark, Lock, FlaskConical } from "lucide-react";
import { useBankTestMode } from "@/hooks/use-bank-test-mode";
import { BANK_DEMO_ACCOUNTS, BANK_DEMO_PIN } from "@/lib/api";

/**
 * Page frame for UrBank. It deliberately looks like a different company's site (light, teal),
 * because in real life the customer leaves the cinema site to pay at their bank.
 * A TEST MODE banner is always visible: no real money is involved.
 */
export const BankShell = ({ children, subtitle = "Secure payment" }: { children: ReactNode; subtitle?: string }) => (
  <div className="min-h-screen bg-slate-100 text-slate-900" style={{ colorScheme: "light" }}>
    <div role="note" className="bg-amber-400 text-amber-950 text-center text-sm font-semibold py-1.5 flex items-center justify-center gap-2">
      <FlaskConical className="w-4 h-4" aria-hidden /> TEST MODE: pretend bank, pretend money. Nothing here is real.
    </div>
    <header className="bg-gradient-to-r from-teal-700 to-emerald-600 text-white">
      <div className="max-w-md mx-auto px-4 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center"><Landmark className="w-5 h-5" aria-hidden /></span>
          <span className="text-xl font-extrabold tracking-tight">UrBank</span>
        </div>
        <span className="flex items-center gap-1 text-sm text-white/90"><Lock className="w-3.5 h-3.5" aria-hidden />{subtitle}</span>
      </div>
    </header>
    <main className="max-w-md mx-auto px-4 py-6">{children}</main>
  </div>
);

/** List of demo accounts with a button to fill the phone field. Shown in test mode only. */
export const DemoAccounts = ({ onPick }: { onPick: (phone: string) => void }) => useBankTestMode() && (
  <details className="rounded-xl border border-dashed border-slate-300 bg-white/60 p-3 text-sm">
    <summary className="cursor-pointer font-medium text-slate-700">Test accounts (PIN {BANK_DEMO_PIN})</summary>
    <ul className="mt-2 space-y-1.5">
      {BANK_DEMO_ACCOUNTS.map((a) => (
        <li key={a.phone} className="flex items-center justify-between gap-2">
          <span><span className="font-mono">{a.phone}</span> · {a.name} <span className="text-slate-500">({a.note})</span></span>
          <button type="button" onClick={() => onPick(a.phone)} className="text-teal-700 font-semibold hover:underline shrink-0">
            Use
          </button>
        </li>
      ))}
    </ul>
  </details>
);

/**
 * 6-digit PIN entry: a real password field (works with the keyboard, screen readers and
 * password managers) plus an on-screen keypad like a banking app.
 */
export const PinPad = ({ value, onChange, id = "pin", label = "6-digit PIN", autoFocus = false }: {
  value: string; onChange: (v: string) => void; id?: string; label?: string; autoFocus?: boolean;
}) => {
  const press = (d: string) => value.length < 6 && onChange(value + d);
  return (
    <div className="space-y-3">
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">{label}</label>
      <input
        id={id}
        type="password"
        autoFocus={autoFocus}
        inputMode="numeric"
        autoComplete="off"
        pattern="\d{6}"
        maxLength={6}
        required
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        className="w-full text-center text-3xl tracking-[0.75em] font-bold rounded-xl border border-slate-300 bg-white py-3 focus:outline-none focus:ring-2 focus:ring-teal-600"
      />
      <div className="grid grid-cols-3 gap-2" aria-label="On-screen keypad">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} type="button" onClick={() => press(d)} aria-label={`Digit ${d}`}
            className="py-3 rounded-xl bg-white border border-slate-200 text-xl font-semibold hover:bg-slate-50 active:bg-slate-100">
            {d}
          </button>
        ))}
        <button type="button" onClick={() => onChange("")} className="py-3 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-200">Clear</button>
        <button type="button" onClick={() => press("0")} aria-label="Digit 0"
          className="py-3 rounded-xl bg-white border border-slate-200 text-xl font-semibold hover:bg-slate-50 active:bg-slate-100">0</button>
        <button type="button" onClick={() => onChange(value.slice(0, -1))} aria-label="Delete last digit"
          className="py-3 rounded-xl text-xl text-slate-600 hover:bg-slate-200">⌫</button>
      </div>
    </div>
  );
};

export const ks = (n: number) => `${Math.round(Number(n)).toLocaleString("en-US")} KS`;
