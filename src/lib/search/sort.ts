export type Sort = "best" | "priceLow" | "priceHigh" | "rating";

export const SORT_LABELS: Record<Sort, string> = {
  best: "Best match",
  priceLow: "Price: low to high",
  priceHigh: "Price: high to low",
  rating: "Top rated",
};
