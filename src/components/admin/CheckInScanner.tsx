import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Html5Qrcode } from "html5-qrcode";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Camera, CameraOff, CheckCircle2, XCircle } from "lucide-react";
import { api, errorMessage, formatDate, formatTime, type Booking } from "@/lib/api";

/** booking is set when ok; message when not. */
type Result = { ok: boolean; code: string; booking?: Booking; message?: string };

const READER_ID = "checkin-qr-reader";

/**
 * Door staff point the phone/laptop camera at a ticket QR (or type the code).
 * The camera needs HTTPS or localhost; on plain http the manual box still works.
 */
export const CheckInScanner = () => {
  const queryClient = useQueryClient();
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const busyRef = useRef(false);
  const lastRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<Result[]>([]);

  const checkIn = useCallback(async (raw: string) => {
    const code = raw.trim().toUpperCase();
    if (!code || busyRef.current) return;
    // The camera reports the same QR many times a second; ignore repeats for 3 s.
    const now = Date.now();
    if (lastRef.current.code === code && now - lastRef.current.at < 3000) return;
    lastRef.current = { code, at: now };
    busyRef.current = true;
    try {
      const booking = await api.admin.checkIn(code);
      const r: Result = { ok: true, code, booking };
      setResult(r);
      setHistory((h) => [r, ...h].slice(0, 8));
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
    } catch (e) {
      const r: Result = { ok: false, code, message: errorMessage(e) };
      setResult(r);
      setHistory((h) => [r, ...h].slice(0, 8));
    } finally {
      busyRef.current = false;
    }
  }, [queryClient]);

  const stop = useCallback(async () => {
    const s = scannerRef.current;
    scannerRef.current = null;
    setScanning(false);
    if (s) {
      try { await s.stop(); } catch { /* already stopped */ }
      try { s.clear(); } catch { /* nothing to clear */ }
    }
  }, []);

  const start = async () => {
    setCameraError(null);
    try {
      const s = new Html5Qrcode(READER_ID, { verbose: false });
      scannerRef.current = s;
      setScanning(true);
      await s.start({ facingMode: "environment" }, { fps: 10, qrbox: { width: 240, height: 240 } },
        (text) => { void checkIn(text); }, () => { /* no QR in this frame */ });
    } catch (e) {
      setScanning(false);
      scannerRef.current = null;
      setCameraError(
        window.isSecureContext
          ? `Couldn't open the camera: ${errorMessage(e)}. Check the browser's camera permission.`
          : "The camera only works over HTTPS (or on localhost). Type the code below instead.");
    }
  };

  useEffect(() => () => { void stop(); }, [stop]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-foreground">Check-in</h1>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-foreground">Scan a ticket</h2>
            {scanning ? (
              <Button variant="outline" onClick={() => void stop()}><CameraOff className="w-4 h-4 mr-2" />Stop camera</Button>
            ) : (
              <Button className="bg-gradient-accent" onClick={() => void start()}><Camera className="w-4 h-4 mr-2" />Start camera</Button>
            )}
          </div>
          <div id={READER_ID} className={`overflow-hidden rounded-lg bg-black ${scanning ? "min-h-[260px]" : "hidden"}`} />
          {cameraError && <p role="alert" className="text-sm text-destructive">{cameraError}</p>}

          <form
            className="flex gap-2"
            onSubmit={(e) => { e.preventDefault(); lastRef.current = { code: "", at: 0 }; void checkIn(manual); setManual(""); }}
          >
            <label htmlFor="manual-code" className="sr-only">Booking code</label>
            <Input
              id="manual-code"
              placeholder="Or type the code, e.g. BK7XQ2M9PA"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              className="font-mono uppercase"
              autoComplete="off"
            />
            <Button type="submit" disabled={!manual.trim()}>Check in</Button>
          </form>
        </Card>

        <Card className="glass-card p-6" aria-live="polite">
          {!result ? (
            <p className="text-muted-foreground">Scan a ticket to see the result here.</p>
          ) : result.ok && result.booking ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3 text-green-500">
                <CheckCircle2 className="w-10 h-10" />
                <span className="text-2xl font-bold">Let them in</span>
              </div>
              <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted-foreground">Code</dt><dd className="font-mono">{result.booking.code}</dd>
                <dt className="text-muted-foreground">Customer</dt><dd>{result.booking.customerName}</dd>
                <dt className="text-muted-foreground">Movie</dt><dd>{result.booking.movieTitle}</dd>
                <dt className="text-muted-foreground">Cinema</dt><dd>{result.booking.theaterName}</dd>
                <dt className="text-muted-foreground">Time</dt><dd>{formatDate(result.booking.startsAt)} · {formatTime(result.booking.startsAt)}</dd>
                <dt className="text-muted-foreground">Seats</dt><dd className="text-lg font-bold">{result.booking.seats.map((s) => s.label).join(", ")}</dd>
                {result.booking.food.length > 0 && (<>
                  <dt className="text-muted-foreground">Food</dt>
                  <dd>{result.booking.food.map((f) => `${f.quantity}× ${f.name}`).join(", ")}</dd>
                </>)}
              </dl>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-3 text-destructive">
                <XCircle className="w-10 h-10" />
                <span className="text-2xl font-bold">Not valid</span>
              </div>
              <p className="font-mono text-sm">{result.code}</p>
              <p className="text-foreground">{result.message}</p>
            </div>
          )}
        </Card>
      </div>

      {history.length > 0 && (
        <Card className="glass-card p-4">
          <h2 className="font-semibold text-foreground mb-2">Recent scans</h2>
          <ul className="space-y-1 text-sm">
            {history.map((h, i) => (
              <li key={i} className="flex items-center gap-2">
                {h.ok && h.booking ? <CheckCircle2 className="w-4 h-4 text-green-500" /> : <XCircle className="w-4 h-4 text-destructive" />}
                <span className="font-mono">{h.code}</span>
                <span className="text-muted-foreground">{h.ok && h.booking ? `${h.booking.customerName} · ${h.booking.seats.map((s) => s.label).join(", ")}` : h.message}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
};
