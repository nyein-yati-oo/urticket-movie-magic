import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { api, errorMessage } from "@/lib/api";

interface ForgotPasswordFormProps {
  onBack: () => void;
}

export const ForgotPasswordForm = ({ onBack }: ForgotPasswordFormProps) => {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSending(true);
    try {
      await api.auth.forgotPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden floating-elements">
      <div className="absolute inset-0 bg-gradient-cinema" />
      <div className="relative z-10 min-h-screen flex items-center justify-center p-4">
        <Card className="w-full max-w-md p-8 glass-card">
          <div className="text-center space-y-6">
            <h1 className="text-3xl font-bold text-foreground">FORGOT PASSWORD</h1>

            {sent ? (
              <div role="status" className="space-y-4 text-left">
                <p className="text-foreground">
                  If an account exists for <strong>{email}</strong>, we've sent it a link to choose a new password.
                </p>
                <p className="text-sm text-muted-foreground">The link works for 30 minutes. Check your spam folder if you don't see it.</p>
              </div>
            ) : (
              <form className="space-y-6" onSubmit={handleSubmit}>
                <p className="text-sm text-muted-foreground text-left">
                  Enter your account's email and we'll send you a link to reset your password.
                </p>
                <div className="space-y-2 text-left">
                  <Label htmlFor="email" className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
                    EMAIL <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="bg-secondary/50 border-border/50 text-foreground placeholder:text-muted-foreground"
                  />
                </div>
                {error && <p role="alert" className="text-sm text-destructive text-left">{error}</p>}
                <Button type="submit" disabled={sending} className="w-full bg-gradient-accent hover:shadow-glow transition-all duration-300 font-medium">
                  {sending ? "SENDING…" : "SEND RESET LINK"}
                </Button>
              </form>
            )}

            <button type="button" onClick={onBack} className="text-primary hover:text-primary/80 transition-colors underline text-sm">
              Back to login
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
};
