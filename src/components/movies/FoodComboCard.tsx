import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Minus, Plus } from "lucide-react";
import { formatKs, type FoodItem } from "@/lib/api";

interface FoodComboCardProps {
  combo: FoodItem;
  /** Leave out quantity/onQuantityChange to show the item without +/- buttons. */
  quantity?: number;
  onQuantityChange?: (id: number, quantity: number) => void;
}

/** The image field may be a URL or an emoji like "🍿". */
export const FoodImage = ({ item, className = "" }: { item: Pick<FoodItem, "image" | "name">; className?: string }) =>
  item.image && /^(https?:)?\//.test(item.image) ? (
    <img src={item.image} alt={item.name} className={`w-full h-full object-cover ${className}`} />
  ) : (
    <div className={`w-full h-full flex items-center justify-center bg-secondary/50 text-6xl ${className}`}>
      <span role="img" aria-label={item.name}>{item.image || "🍿"}</span>
    </div>
  );

export const FoodComboCard = ({ combo, quantity, onQuantityChange }: FoodComboCardProps) => {
  const q = quantity ?? 0;
  return (
    <Card className="bg-card/50 border-border/50 overflow-hidden hover:border-primary/50 transition-all duration-200">
      <div className="relative h-40 overflow-hidden">
        <FoodImage item={combo} />
        <div className="absolute top-2 right-2 bg-primary text-primary-foreground px-2 py-1 rounded font-bold text-sm">
          {formatKs(combo.price)}
        </div>
      </div>

      <div className="p-4 space-y-3">
        <div>
          <h3 className="font-bold text-foreground">{combo.name}</h3>
          <p className="text-xs text-primary">{combo.category}</p>
        </div>
        {combo.description && <p className="text-sm text-muted-foreground">{combo.description}</p>}

        {onQuantityChange && (
          <div className="flex items-center justify-center space-x-4 pt-2">
            <Button
              variant="outline"
              size="icon"
              aria-label={`Remove one ${combo.name}`}
              onClick={() => onQuantityChange(combo.id, Math.max(0, q - 1))}
              className="w-8 h-8"
              disabled={q <= 0}
            >
              <Minus className="w-4 h-4" />
            </Button>
            <span className="font-bold text-lg w-8 text-center" aria-live="polite">{q}</span>
            <Button
              variant="outline"
              size="icon"
              aria-label={`Add one ${combo.name}`}
              onClick={() => onQuantityChange(combo.id, Math.min(20, q + 1))}
              className="w-8 h-8"
              disabled={q >= 20}
            >
              <Plus className="w-4 h-4" />
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
};
