import { useEffect, useState } from "react";
import { api } from "@/lib/api";

/**
 * The ticket's QR code, drawn by the backend (ZXing). The image needs the login token,
 * so it's fetched as a Blob and shown through an object URL.
 */
export const TicketQr = ({ code, size = 200 }: { code: string; size?: number }) => {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    setFailed(false);
    api.bookings.qr(code)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [code]);

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="rounded-lg bg-white p-2" style={{ width: size + 16, height: size + 16 }}>
        {url ? (
          <img src={url} alt={`QR code for ticket ${code}`} width={size} height={size} />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs text-gray-500" role="status">
            {failed ? "QR unavailable" : "Loading…"}
          </div>
        )}
      </div>
      <span className="font-mono text-lg font-bold tracking-widest text-primary">{code}</span>
    </div>
  );
};
