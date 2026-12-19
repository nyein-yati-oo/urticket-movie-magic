import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { api, errorMessage } from "@/lib/api";
import { AdminFormPage, Field } from "@/components/admin/AdminFormPage";

export const AddAdminPage = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [data, setData] = useState({ username: "", email: "", password: "", confirmPassword: "" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (k: keyof typeof data) => (e: React.ChangeEvent<HTMLInputElement>) => setData({ ...data, [k]: e.target.value });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (data.password !== data.confirmPassword) {
      setError("Passwords don't match");
      return;
    }
    setSaving(true);
    try {
      const admin = await api.auth.addAdmin(data.username.trim(), data.email.trim(), data.password);
      queryClient.invalidateQueries({ queryKey: ["admin"] });
      toast({ title: "Admin added", description: `${admin.email} can now sign in to the admin dashboard.` });
      navigate("/admin");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminFormPage title="Add New Admin" backTo="dashboard">
      <form onSubmit={handleSubmit} className="space-y-6">
        <p className="text-sm text-muted-foreground">
          The new admin signs in with this email and password, and can manage everything you can. Share the password with them privately.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Field label="Name" htmlFor="a-name" required>
            <Input id="a-name" value={data.username} onChange={set("username")} maxLength={50} required />
          </Field>
          <Field label="Email" htmlFor="a-email" required>
            <Input id="a-email" type="email" autoComplete="off" value={data.email} onChange={set("email")} required />
          </Field>
          <Field label="Password" htmlFor="a-password" required hint="At least 8 characters">
            <Input id="a-password" type="password" autoComplete="new-password" minLength={8} maxLength={72} value={data.password} onChange={set("password")} required />
          </Field>
          <Field label="Confirm password" htmlFor="a-confirm" required>
            <Input id="a-confirm" type="password" autoComplete="new-password" value={data.confirmPassword} onChange={set("confirmPassword")} required />
          </Field>
        </div>

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

        <div className="flex justify-end space-x-4">
          <Button type="button" variant="outline" onClick={() => navigate("/admin")}>Cancel</Button>
          <Button type="submit" disabled={saving} className="bg-gradient-accent text-background">
            {saving ? "Adding…" : "Add Admin"}
          </Button>
        </div>
      </form>
    </AdminFormPage>
  );
};
