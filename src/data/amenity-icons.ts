import {
  AirVent,
  Bath,
  CookingPot,
  Flame,
  FlameKindling,
  Laptop,
  Mountain,
  PawPrint,
  Sailboat,
  SquareParking,
  Trees,
  Umbrella,
  Waves,
  WavesLadder,
  Wifi,
  type LucideIcon,
} from "lucide-react-native";

import { AMENITY_LABELS, type HighlightKey } from "./amenities";

const ICONS: Record<HighlightKey, LucideIcon> = {
  hotTub: Bath,
  pool: WavesLadder,
  oceanView: Waves,
  fireplace: Flame,
  wifi: Wifi,
  kitchen: CookingPot,
  parking: SquareParking,
  workspace: Laptop,
  ac: AirVent,
  firePit: FlameKindling,
  beachAccess: Umbrella,
  forestView: Trees,
  mountainView: Mountain,
  lakeView: Sailboat,
  pets: PawPrint,
};

/** Label + Lucide icon for a Tag. */
export const amenityTag = (key: HighlightKey) => ({ label: AMENITY_LABELS[key], icon: ICONS[key] });
