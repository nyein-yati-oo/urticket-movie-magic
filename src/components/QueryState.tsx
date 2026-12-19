import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api";

/** Small shared loading / error / empty messages for data that comes from the backend. */
export const Loading = ({ text = "Loading…" }: { text?: string }) => (
  <div role="status" className="py-12 text-center text-muted-foreground">{text}</div>
);

export const LoadError = ({ error, onRetry }: { error: unknown; onRetry?: () => void }) => (
  <div role="alert" className="py-12 text-center space-y-3">
    <p className="text-destructive">{errorMessage(error)}</p>
    {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}
  </div>
);

export const Empty = ({ text }: { text: string }) => (
  <div className="py-12 text-center text-muted-foreground">{text}</div>
);
