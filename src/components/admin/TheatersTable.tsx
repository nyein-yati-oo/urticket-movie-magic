import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Search, Edit, Settings } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { api, errorMessage, formatKs, type Theater, type TheaterInput, type TheaterStatus } from "@/lib/api";
import { Empty, LoadError, Loading } from "@/components/QueryState";
import { Field } from "@/components/admin/AdminFormPage";

const FACILITIES = ["2D", "3D", "IMAX", "4DX"];

type FormState = {
  name: string; location: string; rowCount: string; seatsPerRow: string;
  premiumRows: string; regularRows: string; economyRows: string;
  premium: string; regular: string; economy: string; basic: string;
  facilities: string[]; status: TheaterStatus;
};

const blank: FormState = {
  name: "", location: "", rowCount: "14", seatsPerRow: "12",
  premiumRows: "2", regularRows: "3", economyRows: "3",
  premium: "26000", regular: "12000", economy: "11000", basic: "5000",
  facilities: ["2D"], status: "ACTIVE",
};

const toForm = (t: Theater): FormState => ({
  name: t.name, location: t.location, rowCount: String(t.rowCount), seatsPerRow: String(t.seatsPerRow),
  premiumRows: String(t.premiumRows), regularRows: String(t.regularRows), economyRows: String(t.economyRows),
  premium: String(t.pricing.premium), regular: String(t.pricing.regular),
  economy: String(t.pricing.economy), basic: String(t.pricing.basic),
  facilities: [...t.facilities], status: t.status,
});

const statusVariant = (s: TheaterStatus) => (s === "ACTIVE" ? "default" : s === "MAINTENANCE" ? "secondary" : "destructive");
const statusLabel: Record<TheaterStatus, string> = { ACTIVE: "Active", MAINTENANCE: "Maintenance", INACTIVE: "Inactive" };

export const TheatersTable = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Theater | null>(null);
  const [form, setForm] = useState<FormState>(blank);
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({ queryKey: ["theaters"], queryFn: api.theaters.list });

  const save = useMutation({
    mutationFn: (body: TheaterInput) => (editing ? api.theaters.update(editing.id, body) : api.theaters.create(body)),
    onSuccess: (t) => {
      toast({ title: editing ? "Theater updated" : "Theater added", description: t.name });
      queryClient.invalidateQueries({ queryKey: ["theaters"] });
      setDialogOpen(false);
    },
    onError: (e) => setError(errorMessage(e)),
  });

  const openAdd = () => { setEditing(null); setForm(blank); setError(null); setDialogOpen(true); };
  const openEdit = (t: Theater) => { setEditing(t); setForm(toForm(t)); setError(null); setDialogOpen(true); };
  const set = (k: keyof FormState, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const n = (s: string) => Number(s);
    if (n(form.premiumRows) + n(form.regularRows) + n(form.economyRows) > n(form.rowCount)) {
      setError("Premium + regular + economy rows can't be more than the total rows.");
      return;
    }
    save.mutate({
      name: form.name.trim(), location: form.location.trim(),
      rowCount: n(form.rowCount), seatsPerRow: n(form.seatsPerRow),
      premiumRows: n(form.premiumRows), regularRows: n(form.regularRows), economyRows: n(form.economyRows),
      pricing: { premium: n(form.premium), regular: n(form.regular), economy: n(form.economy), basic: n(form.basic) },
      facilities: form.facilities, status: form.status,
    });
  };

  const filtered = (query.data ?? []).filter((t) =>
    `${t.name} ${t.location}`.toLowerCase().includes(searchTerm.toLowerCase())
    && (statusFilter === "all" || t.status === statusFilter));

  const basicRows = Math.max(0, Number(form.rowCount) - Number(form.premiumRows) - Number(form.regularRows) - Number(form.economyRows));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Theater Management</h1>
        <Button className="bg-gradient-accent hover:shadow-glow" onClick={openAdd}>
          <Plus className="w-4 h-4 mr-2" />
          Add Theater
        </Button>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Theater" : "Add New Theater"}</DialogTitle>
            <DialogDescription>
              Rows are lettered A, B, C… from the screen. The first rows are Premium, then Regular, then Economy; the rest are Basic.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Theater Name" htmlFor="t-name" required>
                <Input id="t-name" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. CINEMA 04" required />
              </Field>
              <Field label="Location" htmlFor="t-location" required>
                <Input id="t-location" value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="e.g. J Cineplex (Junction City)" required />
              </Field>
              <Field label="Rows" htmlFor="t-rows" required>
                <Input id="t-rows" type="number" min={1} max={25} value={form.rowCount} onChange={(e) => set("rowCount", e.target.value)} required />
              </Field>
              <Field label="Seats per row" htmlFor="t-cols" required>
                <Input id="t-cols" type="number" min={1} max={50} value={form.seatsPerRow} onChange={(e) => set("seatsPerRow", e.target.value)} required />
              </Field>
            </div>

            <div>
              <h4 className="text-sm font-medium mb-2">Seat tiers</h4>
              <div className="grid grid-cols-4 gap-3">
                {([
                  ["Premium", "premiumRows", "premium"],
                  ["Regular", "regularRows", "regular"],
                  ["Economy", "economyRows", "economy"],
                ] as const).map(([label, rowsKey, priceKey]) => (
                  <div key={label} className="space-y-2">
                    <Field label={`${label} rows`} htmlFor={`t-${rowsKey}`}>
                      <Input id={`t-${rowsKey}`} type="number" min={0} value={form[rowsKey]} onChange={(e) => set(rowsKey, e.target.value)} required />
                    </Field>
                    <Field label="Price (KS)" htmlFor={`t-${priceKey}`}>
                      <Input id={`t-${priceKey}`} type="number" min={0} step={500} value={form[priceKey]} onChange={(e) => set(priceKey, e.target.value)} required />
                    </Field>
                  </div>
                ))}
                <div className="space-y-2">
                  <div>
                    <p className="block text-sm font-medium text-foreground mb-2">Basic rows</p>
                    <p className="h-10 flex items-center text-muted-foreground">{basicRows} (the rest)</p>
                  </div>
                  <Field label="Price (KS)" htmlFor="t-basic">
                    <Input id="t-basic" type="number" min={0} step={500} value={form.basic} onChange={(e) => set("basic", e.target.value)} required />
                  </Field>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <fieldset>
                <legend className="block text-sm font-medium text-foreground mb-2">Facilities</legend>
                <div className="flex gap-4 flex-wrap">
                  {FACILITIES.map((f) => (
                    <label key={f} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={form.facilities.includes(f)}
                        onCheckedChange={(v) => setForm((s) => ({
                          ...s, facilities: v ? [...s.facilities, f] : s.facilities.filter((x) => x !== f),
                        }))}
                      />
                      {f}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Field label="Status" htmlFor="t-status">
                <Select value={form.status} onValueChange={(v) => set("status", v)}>
                  <SelectTrigger id="t-status"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="MAINTENANCE">Maintenance</SelectItem>
                    <SelectItem value="INACTIVE">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

            <div className="flex justify-end space-x-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={save.isPending} className="bg-gradient-accent hover:shadow-glow">
                {save.isPending ? "Saving…" : editing ? "Update Theater" : "Add Theater"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Card className="p-6 bg-card/50 border-border/50">
        <div className="flex flex-wrap gap-4 items-end">
          <div className="flex-1 min-w-[200px]">
            <label htmlFor="theater-search" className="text-sm font-medium text-foreground mb-2 block">Search</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
              <Input id="theater-search" placeholder="Search theaters..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" />
            </div>
          </div>
          <div className="min-w-[150px]">
            <label htmlFor="theater-status" className="text-sm font-medium text-foreground mb-2 block">Status</label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger id="theater-status"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="MAINTENANCE">Maintenance</SelectItem>
                <SelectItem value="INACTIVE">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      <Card className="bg-card/50 border-border/50">
        {query.isLoading ? <Loading /> :
          query.isError ? <LoadError error={query.error} onRetry={() => query.refetch()} /> :
          filtered.length === 0 ? <Empty text="No theaters found." /> : (
            <Table>
              <TableHeader>
                <TableRow className="border-border/50">
                  <TableHead className="text-foreground">Theater</TableHead>
                  <TableHead className="text-foreground">Location</TableHead>
                  <TableHead className="text-foreground">Layout</TableHead>
                  <TableHead className="text-foreground">Seat Pricing</TableHead>
                  <TableHead className="text-foreground">Capacity</TableHead>
                  <TableHead className="text-foreground">Facilities</TableHead>
                  <TableHead className="text-foreground">Status</TableHead>
                  <TableHead className="text-foreground">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((t) => (
                  <TableRow key={t.id} className="border-border/50">
                    <TableCell className="text-foreground font-medium">{t.name}</TableCell>
                    <TableCell className="text-muted-foreground">{t.location}</TableCell>
                    <TableCell className="text-muted-foreground">{t.rowCount}×{t.seatsPerRow}</TableCell>
                    <TableCell>
                      <div className="space-y-1 text-xs">
                        <div>Premium: {formatKs(t.pricing.premium)}</div>
                        <div>Regular: {formatKs(t.pricing.regular)}</div>
                        <div>Economy: {formatKs(t.pricing.economy)}</div>
                        <div>Basic: {formatKs(t.pricing.basic)}</div>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{t.capacity}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {t.facilities.map((f) => <Badge key={f} variant="secondary" className="text-xs">{f}</Badge>)}
                      </div>
                    </TableCell>
                    <TableCell><Badge variant={statusVariant(t.status)}>{statusLabel[t.status]}</Badge></TableCell>
                    <TableCell>
                      <div className="flex space-x-2">
                        <Button variant="ghost" size="icon" aria-label={`Seat pricing for ${t.name}`} title="Manage Seat Pricing" onClick={() => navigate(`/admin/theater/${t.id}/pricing`)} className="hover:bg-primary/10">
                          <Settings className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label={`Edit ${t.name}`} onClick={() => openEdit(t)} className="hover:bg-primary/10">
                          <Edit className="w-4 h-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
      </Card>
    </div>
  );
};
