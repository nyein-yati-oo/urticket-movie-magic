import { useState, type FormEvent, type ReactNode } from "react";
import { PinPad, ks } from "@/components/bank/BankShell";
import { api, errorMessage, type BankAccount, type BankRecipient } from "@/lib/api";

export const fieldClass =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-lg focus:outline-none focus:ring-2 focus:ring-teal-600";
export const primaryButton =
  "w-full py-3.5 rounded-xl bg-teal-700 text-white text-lg font-bold hover:bg-teal-800 disabled:opacity-50";
const quietButton = "w-full py-2 text-slate-600 hover:text-slate-900 text-sm";

export const BankError = ({ children }: { children: ReactNode }) =>
  children ? <p role="alert" className="rounded-lg bg-red-50 text-red-700 text-sm p-3">{children}</p> : null;

const Field = ({ id, label, children }: { id: string; label: string; children: ReactNode }) => (
  <div>
    <label htmlFor={id} className="block text-sm font-medium text-slate-700 mb-1">{label}</label>
    {children}
  </div>
);

/** Runs a request while tracking "busy" and the error message. */
const useSubmit = () => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (fn: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, submit };
};

/** New PIN in two steps (choose, then repeat), so a typing mistake can't lock the customer out. */
const useNewPin = () => {
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [step, setStep] = useState<1 | 2>(1);
  const restart = () => { setFirst(""); setSecond(""); setStep(1); };
  return { first, setFirst, second, setSecond, step, setStep, restart };
};

export const OpenAccountForm = ({ onOpened, onBack }: {
  onOpened: (account: BankAccount, phone: string, pin: string) => void;
  onBack: () => void;
}) => {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const pin = useNewPin();
  const { busy, error, setError, submit } = useSubmit();

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (pin.step === 1) { setError(null); pin.setStep(2); return; }
    if (pin.first !== pin.second) { setError("The two PINs don't match. Choose your PIN again."); pin.restart(); return; }
    void submit(async () => {
      try {
        onOpened(await api.bank.openAccount(name, phone, pin.first), phone, pin.first);
      } catch (err) {
        pin.restart();
        throw err;
      }
    });
  };

  return (
    <form className="bg-white rounded-2xl shadow-sm p-5 space-y-4" onSubmit={onSubmit}>
      <h1 className="text-xl font-bold">Open an UrBank account</h1>
      <Field id="open-name" label="Your name">
        <input id="open-name" required maxLength={60} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />
      </Field>
      <Field id="open-phone" label="Phone number">
        <input id="open-phone" type="tel" inputMode="tel" autoComplete="off" required value={phone}
          onChange={(e) => setPhone(e.target.value)} placeholder="09xxxxxxxxx" className={fieldClass} />
      </Field>
      {pin.step === 1
        ? <PinPad key="open-pin" id="open-pin" label="Choose a 6-digit PIN" value={pin.first} onChange={pin.setFirst} />
        : <PinPad autoFocus key="open-pin2" id="open-pin2" label="Enter the PIN again" value={pin.second} onChange={pin.setSecond} />}
      <BankError>{error}</BankError>
      <button type="submit" className={primaryButton}
        disabled={busy || !name.trim() || !phone.trim() || (pin.step === 1 ? pin.first : pin.second).length !== 6}>
        {busy ? "Opening…" : pin.step === 1 ? "Continue" : "Open account"}
      </button>
      <button type="button" onClick={onBack} className={quietButton}>I already have an account</button>
    </form>
  );
};

export const TransferForm = ({ phone, pin, balance, onDone, onCancel }: {
  phone: string;
  pin: string;
  balance: number;
  onDone: (account: BankAccount, message: string) => void;
  onCancel: () => void;
}) => {
  const [toPhone, setToPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  // Set once the recipient is checked. requestId stays the same on retries, so money can't be sent twice.
  const [review, setReview] = useState<{ to: BankRecipient; requestId: string } | null>(null);
  const { busy, error, setError, submit } = useSubmit();
  const value = Number(amount);

  const check = (e: FormEvent) => {
    e.preventDefault();
    if (value > balance) { setError(`You only have ${ks(balance)}.`); return; }
    void submit(async () => {
      const to = await api.bank.recipient(phone, pin, toPhone);
      setReview({ to, requestId: newRequestId() });
    });
  };

  if (review) {
    return (
      <section className="bg-white rounded-2xl shadow-sm p-5 space-y-4" aria-labelledby="review-heading">
        <h2 id="review-heading" className="text-lg font-bold">Check before you send</h2>
        <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-slate-500">To</dt><dd className="text-right font-semibold">{review.to.maskedName}</dd>
          <dt className="text-slate-500">Phone</dt><dd className="text-right font-mono">{review.to.phone}</dd>
          <dt className="text-slate-500">Amount</dt><dd className="text-right font-semibold text-lg">{ks(value)}</dd>
          {note.trim() && <><dt className="text-slate-500">Note</dt><dd className="text-right break-words min-w-0">{note}</dd></>}
        </dl>
        <BankError>{error}</BankError>
        <button type="button" disabled={busy} className={primaryButton}
          onClick={() => void submit(async () => {
            const account = await api.bank.transfer({ phone, pin, toPhone: review.to.phone, amount: value, note, requestId: review.requestId });
            onDone(account, `${ks(value)} sent to ${review.to.maskedName}.`);
          })}>
          {busy ? "Sending…" : `Send ${ks(value)}`}
        </button>
        <button type="button" disabled={busy} onClick={() => { setReview(null); setError(null); }} className={quietButton}>Change details</button>
      </section>
    );
  }

  return (
    <form className="bg-white rounded-2xl shadow-sm p-5 space-y-4" onSubmit={check}>
      <h2 className="text-lg font-bold">Send money</h2>
      <Field id="to-phone" label="Recipient's phone number">
        <input id="to-phone" type="tel" inputMode="tel" autoComplete="off" required value={toPhone}
          onChange={(e) => setToPhone(e.target.value)} placeholder="09xxxxxxxxx" className={fieldClass} />
      </Field>
      <Field id="to-amount" label="Amount (KS)">
        <input id="to-amount" type="number" inputMode="numeric" min={1} max={1000000} step={1} required value={amount}
          onChange={(e) => setAmount(e.target.value)} className={fieldClass} />
      </Field>
      <Field id="to-note" label="Note (optional)">
        <input id="to-note" maxLength={60} autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} className={fieldClass} />
      </Field>
      <BankError>{error}</BankError>
      <button type="submit" disabled={busy} className={primaryButton}>{busy ? "Checking…" : "Continue"}</button>
      <button type="button" onClick={onCancel} className={quietButton}>Cancel</button>
    </form>
  );
};

export const ChangePinForm = ({ phone, pin, onChanged, onCancel }: {
  phone: string;
  pin: string;
  onChanged: (newPin: string) => void;
  onCancel: () => void;
}) => {
  const [current, setCurrent] = useState("");
  const [currentOk, setCurrentOk] = useState(false);
  const next = useNewPin();
  const { busy, error, setError, submit } = useSubmit();

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!currentOk) {
      if (current === pin) setCurrentOk(true);
      else { setCurrent(""); setError("That isn't your current PIN."); }
      return;
    }
    if (next.step === 1) { next.setStep(2); return; }
    if (next.first !== next.second) { setError("The two PINs don't match. Choose your new PIN again."); next.restart(); return; }
    void submit(async () => {
      try {
        await api.bank.changePin(phone, pin, next.first);
      } catch (err) {
        next.restart();
        throw err;
      }
      onChanged(next.first);
    });
  };

  const entered = !currentOk ? current : next.step === 1 ? next.first : next.second;
  return (
    <form className="bg-white rounded-2xl shadow-sm p-5 space-y-4" onSubmit={onSubmit}>
      <h2 className="text-lg font-bold">Change PIN</h2>
      {!currentOk ? <PinPad autoFocus key="cp-old" id="cp-old" label="Current PIN" value={current} onChange={setCurrent} />
        : next.step === 1 ? <PinPad autoFocus key="cp-new" id="cp-new" label="New 6-digit PIN" value={next.first} onChange={next.setFirst} />
        : <PinPad autoFocus key="cp-new2" id="cp-new2" label="Enter the new PIN again" value={next.second} onChange={next.setSecond} />}
      <BankError>{error}</BankError>
      <button type="submit" disabled={busy || entered.length !== 6} className={primaryButton}>
        {busy ? "Saving…" : currentOk && next.step === 2 ? "Change PIN" : "Continue"}
      </button>
      <button type="button" onClick={onCancel} className={quietButton}>Cancel</button>
    </form>
  );
};

/** A random UUID. crypto.randomUUID only exists on https:// and localhost, so build it by hand otherwise. */
const newRequestId = () => {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
