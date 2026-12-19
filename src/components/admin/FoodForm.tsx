import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { api, errorMessage, type FoodItem } from "@/lib/api";
import { Field } from "@/components/admin/AdminFormPage";

const CATEGORIES = ["Snacks", "Drinks", "Food", "Combo", "Dessert"];

/** Shared by Add Food and Edit Food. Pass `item` to edit. */
export const FoodForm = ({ item }: { item?: FoodItem }) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [data, setData] = useState({ name: "", price: "", category: "Snacks", description: "", image: "", available: true });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (item) setData({
      name: item.name, price: String(item.price), category: item.category,
      description: item.description ?? "", image: item.image ?? "", available: item.available,
    });
  }, [item]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const body = {
      name: data.name.trim(),
      price: Number(data.price),
      category: data.category,
      description: data.description.trim() || null,
      image: data.image.trim() || null,
      available: data.available,
    };
    setSaving(true);
    try {
      if (item) await api.food.update(item.id, body);
      else await api.food.create(body);
      queryClient.invalidateQueries({ queryKey: ["food"] });
      toast({ title: item ? "Food item updated" : "Food item added", description: body.name });
      navigate("/admin?tab=food");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const categories = CATEGORIES.includes(data.category) ? CATEGORIES : [data.category, ...CATEGORIES];

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Field label="Food Name" htmlFor="name" required>
          <Input id="name" value={data.name} onChange={(e) => setData({ ...data, name: e.target.value })} maxLength={100} required />
        </Field>
        <Field label="Price (KS)" htmlFor="price" required>
          <Input id="price" type="number" min={0} step={100} value={data.price} onChange={(e) => setData({ ...data, price: e.target.value })} placeholder="e.g. 6000" required />
        </Field>
        <Field label="Category" htmlFor="category" required>
          <Select value={data.category} onValueChange={(v) => setData({ ...data, category: v })}>
            <SelectTrigger id="category"><SelectValue /></SelectTrigger>
            <SelectContent>{categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label="Image" htmlFor="image" hint="An emoji like 🍿 or an image URL">
          <Input id="image" value={data.image} onChange={(e) => setData({ ...data, image: e.target.value })} maxLength={500} placeholder="🍿" />
        </Field>
      </div>
      <Field label="Description" htmlFor="description">
        <Textarea id="description" value={data.description} onChange={(e) => setData({ ...data, description: e.target.value })} maxLength={500} rows={3} />
      </Field>
      <div className="flex items-center space-x-2">
        <Checkbox id="available" checked={data.available} onCheckedChange={(v) => setData({ ...data, available: v === true })} />
        <label htmlFor="available" className="text-sm text-foreground">Available (shown to customers)</label>
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="flex justify-end space-x-4 pt-4">
        <Button type="button" variant="outline" onClick={() => navigate("/admin?tab=food")}>Cancel</Button>
        <Button type="submit" disabled={saving} className="bg-gradient-accent text-background">
          {saving ? "Saving…" : item ? "Save Changes" : "Add Food Item"}
        </Button>
      </div>
    </form>
  );
};
