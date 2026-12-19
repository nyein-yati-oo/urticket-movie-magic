import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ArrowLeft, User } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { api, errorMessage } from "@/lib/api";
import { LoginForm } from "@/components/auth/LoginForm";

export const EditProfilePage = ({ onBack }: { onBack?: () => void } = {}) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, setUser, loading } = useAuth();

  const [form, setForm] = useState({ username: "", phone: "", currentPassword: "", newPassword: "", confirmPassword: "" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) setForm((f) => ({ ...f, username: user.username, phone: user.phone ?? "" }));
  }, [user]);

  if (loading) return <div className="min-h-screen bg-gradient-cinema" />;
  if (!user) return <LoginForm onClose={() => navigate("/")} />;

  const change = (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const goBack = () => (onBack ? onBack() : navigate("/"));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.newPassword && form.newPassword !== form.confirmPassword) {
      setError("New passwords don't match");
      return;
    }
    setSaving(true);
    try {
      const updated = await api.auth.updateMe({
        username: form.username,
        phone: form.phone || null,
        currentPassword: form.newPassword ? form.currentPassword : undefined,
        newPassword: form.newPassword || undefined,
      });
      setUser(updated);
      setForm((f) => ({ ...f, currentPassword: "", newPassword: "", confirmPassword: "" }));
      toast({ title: "Profile updated", description: "Your changes were saved." });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-cinema">
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center mb-8">
          <Button variant="ghost" onClick={goBack} className="mr-4 text-foreground hover:bg-secondary/50">
            <ArrowLeft className="w-5 h-5 mr-2" />
            Back
          </Button>
          <h1 className="text-3xl font-bold gradient-text">Edit Profile</h1>
        </div>

        <Card className="glass-card max-w-2xl mx-auto">
          <CardHeader>
            <CardTitle className="text-2xl text-center">Update Your Information</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="flex flex-col items-center">
                <Avatar className="w-24 h-24">
                  <AvatarFallback><User className="w-12 h-12" /></AvatarFallback>
                </Avatar>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="username">Name</Label>
                  <Input id="username" name="username" required maxLength={50} value={form.username} onChange={change} className="bg-input border-border text-foreground" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email (can't be changed)</Label>
                  <Input id="email" type="email" value={user.email} readOnly disabled className="bg-input border-border text-foreground" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input id="phone" name="phone" maxLength={30} value={form.phone} onChange={change} className="bg-input border-border text-foreground" />
                </div>
              </div>

              <fieldset className="space-y-4 border-t border-border/50 pt-6">
                <legend className="text-sm font-medium text-muted-foreground">Change password (optional)</legend>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="currentPassword">Current password</Label>
                    <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" value={form.currentPassword} onChange={change} required={!!form.newPassword} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="newPassword">New password</Label>
                    <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={8} value={form.newPassword} onChange={change} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">Confirm new</Label>
                    <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" value={form.confirmPassword} onChange={change} required={!!form.newPassword} />
                  </div>
                </div>
              </fieldset>

              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

              <div className="flex justify-end space-x-4 pt-2">
                <Button type="button" variant="outline" onClick={goBack}>Cancel</Button>
                <Button type="submit" disabled={saving} className="bg-gradient-accent text-background font-medium shadow-glow">
                  {saving ? "Saving…" : "Save Changes"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
