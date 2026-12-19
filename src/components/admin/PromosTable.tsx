import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Edit, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { api, errorMessage, formatDate, formatKs, type Promo, type PromoInput, type PromoType } from "@/lib/api";
import { Empty, LoadError, Loading } from "@/components/QueryState";
import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { Field } from "@/components/admin/AdminFormPage";

type FormState = {
  code: string; description: string; discountType: PromoType; discountValue: string;
  minTotal: string; maxUses: string; validFrom: string; validUntil: string; active: boolean;
};
const blank: FormState = {
  code: "", description: "", discountType: "PERCENT", discountValue: "10",
  minTotal: "0", maxUses: "", validFrom: "", validUntil: "", active: true,
};

const describe = (p: Promo) =>
  p.discountType === "PERCENT" ? `${Number(p.discountValue)}% off` : `${formatKs(p.discountValue)} off`;

const statusOf = (p: Promo) => {
  const today = new Date().toISOString().slice(0, 10);
  if (!p.active) return { label: "Off", cls: "bg-gray-500/20 text-gray-400 border-gray-500/30" };
  if (p.validUntil && p.validUntil < today) return { label: "Expired", cls: "bg-red-500/20 text-red-400 border-red-500/30" };
  if (p.validFrom && p.validFrom > today) return { label: "Scheduled", cls: "bg-blue-500/20 text-blue-400 border-blue-500/30" };
  if (p.maxUses != null && p.usedCount >= p.maxUses) return { label: "Used up", cls: "bg-orange-500/20 text-orange-400 border-orange-500/30" };
  return { label: "Active", cls: "bg-green-500/20 text-green-400 border-green-500/30" };
};

export const PromosTable = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["promos"], queryFn: api.promos.list });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Promo | null>(null);
  const [form, setForm] = useState<FormState>(blank);
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (body: PromoInput) => (editing ? api.promos.update(editing.id, body) : api.promos.create(body)),
    onSuccess: (p) => {
      toast({ title: editing ? "Promo updated" : "Promo created", description: p.code });
      queryClient.invalidateQueries({ queryKey: ["promos"] });
      setOpen(false);
    },
    onError: (e) => setError(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.promos.remove(id),
    onSuccess: () => { toast({ title: "Promo deleted" }); queryClient.invalidateQueries({ queryKey: ["promos"] }); },
    onError: (e) => toast({ title: "Couldn't delete", description: errorMessage(e), variant: "destructive" }),
  });

  const openAdd = () => { setEditing(null); setForm(blank); setError(null); setOpen(true); };
  const openEdit = (p: Promo) => {
    setEditing(p);
    setForm({
      code: p.code, description: p.description ?? "", discountType: p.discountType,
      discountValue: String(p.discountValue), minTotal: String(p.minTotal), maxUses: p.maxUses == null ? "" : String(p.maxUses),
      validFrom: p.validFrom ?? "", validUntil: p.validUntil ?? "", active: p.active,
    });
    setError(null);
    setOpen(true);
  };
  const set = (k: keyof FormState, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    save.mutate({
      code: form.code.trim().toUpperCase(),
      description: form.description.trim() || null,
      discountType: form.discountType,
      discountValue: Number(form.discountValue),
      minTotal: Number(form.minTotal || 0),
      maxUses: form.maxUses ? Number(form.maxUses) : null,
      validFrom: form.validFrom || null,
      validUntil: form.validUntil || null,
      active: form.active,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Promo codes</h1>
          <p className="text-sm text-muted-foreground">Customers type these at checkout. The free-ticket loyalty reward is automatic and needs no code.</p>
        </div>
        <Button className="bg-gradient-accent hover:shadow-glow" onClick={openAdd}><Plus className="w-4 h-4 mr-2" />New promo</Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.code}` : "New promo code"}</DialogTitle>
            <DialogDescription>The discount comes off the order total (after any free-seat reward).</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Code" htmlFor="p-code" required hint="Letters, numbers, - and _">
                <Input id="p-code" value={form.code} onChange={(e) => set("code", e.target.value)} className="uppercase" maxLength={30} pattern="[A-Za-z0-9_-]+" required />
              </Field>
              <Field label="Description" htmlFor="p-desc" hint="Shown to the customer">
                <Input id="p-desc" value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={200} placeholder="10% off your booking" />
              </Field>
              <Field label="Discount type" htmlFor="p-type" required>
                <Select value={form.discountType} onValueChange={(v) => set("discountType", v)}>
                  <SelectTrigger id="p-type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PERCENT">Percent (%)</SelectItem>
                    <SelectItem value="FIXED">Fixed amount (KS)</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label={form.discountType === "PERCENT" ? "Percent off" : "KS off"} htmlFor="p-value" required>
                <Input id="p-value" type="number" min={1} max={form.discountType === "PERCENT" ? 100 : undefined}
                  step={form.discountType === "PERCENT" ? 1 : 500} value={form.discountValue} onChange={(e) => set("discountValue", e.target.value)} required />
              </Field>
              <Field label="Minimum order (KS)" htmlFor="p-min">
                <Input id="p-min" type="number" min={0} step={1000} value={form.minTotal} onChange={(e) => set("minTotal", e.target.value)} />
              </Field>
              <Field label="Max uses" htmlFor="p-max" hint="Empty = unlimited">
                <Input id="p-max" type="number" min={1} value={form.maxUses} onChange={(e) => set("maxUses", e.target.value)} />
              </Field>
              <Field label="Valid from" htmlFor="p-from">
                <Input id="p-from" type="date" value={form.validFrom} onChange={(e) => set("validFrom", e.target.value)} />
              </Field>
              <Field label="Valid until" htmlFor="p-until">
                <Input id="p-until" type="date" value={form.validUntil} onChange={(e) => set("validUntil", e.target.value)} />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={form.active} onCheckedChange={(v) => set("active", v === true)} /> Active
            </label>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={save.isPending} className="bg-gradient-accent">{save.isPending ? "Saving…" : "Save"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Card className="glass-card">
        {query.isLoading ? <Loading /> :
          query.isError ? <LoadError error={query.error} onRetry={() => query.refetch()} /> :
          (query.data ?? []).length === 0 ? <Empty text="No promo codes yet." /> : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border/50">
                    {["Code", "Discount", "Min. order", "Used", "Valid", "Status", ""].map((h) => (
                      <th key={h} className="text-left p-4 text-muted-foreground font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {query.data!.map((p) => {
                    const st = statusOf(p);
                    return (
                      <tr key={p.id} className="border-b border-border/30 hover:bg-secondary/30">
                        <td className="p-4">
                          <div className="font-mono font-bold text-foreground">{p.code}</div>
                          {p.description && <div className="text-xs text-muted-foreground">{p.description}</div>}
                        </td>
                        <td className="p-4 text-foreground">{describe(p)}</td>
                        <td className="p-4 text-muted-foreground">{Number(p.minTotal) > 0 ? formatKs(p.minTotal) : "—"}</td>
                        <td className="p-4 text-muted-foreground">{p.usedCount}{p.maxUses != null ? ` / ${p.maxUses}` : ""}</td>
                        <td className="p-4 text-muted-foreground text-sm">
                          {p.validFrom || p.validUntil ? `${p.validFrom ? formatDate(p.validFrom) : "…"} – ${p.validUntil ? formatDate(p.validUntil) : "…"}` : "Always"}
                        </td>
                        <td className="p-4"><Badge className={`${st.cls} border`}>{st.label}</Badge></td>
                        <td className="p-4">
                          <div className="flex gap-1">
                            <Button variant="ghost" size="icon" aria-label={`Edit ${p.code}`} onClick={() => openEdit(p)}><Edit className="w-4 h-4" /></Button>
                            <ConfirmButton title={`Delete ${p.code}?`} description="Customers won't be able to use it any more. Past bookings keep their discount." confirmLabel="Delete"
                              onConfirm={() => remove.mutate(p.id)}
                              trigger={<Button variant="ghost" size="icon" aria-label={`Delete ${p.code}`} className="hover:text-destructive"><Trash2 className="w-4 h-4" /></Button>} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
      </Card>
    </div>
  );
};
