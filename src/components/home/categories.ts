import { Building2, House, TreePalm, TreePine, Waves, type LucideIcon } from "lucide-react-native";

import type { PropertyType } from "@/data/stay-types";

export type Category = "all" | PropertyType;

/** Home category chips and the filter sheet's type picker. */
export const CATEGORIES: { key: Category; label: string; icon: LucideIcon }[] = [
  { key: "all", label: "All Stays", icon: House },
  { key: "cabin", label: "Cabins", icon: TreePine },
  { key: "beach", label: "Beach", icon: Waves },
  { key: "city", label: "City", icon: Building2 },
  { key: "villa", label: "Villas", icon: TreePalm },
];
