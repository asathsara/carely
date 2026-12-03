import { Badge } from "@/components/ui/badge";
import type { MedicineStockView } from "@/lib/schemas/pharmacy";

export function StockBadge({ medicine }: { medicine: MedicineStockView }) {
  if (medicine.isActive && medicine.quantityOnHand > 0) return null;

  return (
    <Badge
      className={
        medicine.isActive ? "bg-red-50 text-red-700" : "bg-muted text-muted-foreground"
      }
    >
      {medicine.isActive ? "Out of stock" : "Inactive"}
    </Badge>
  );
}
