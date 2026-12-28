export type ParcelType = "DOCUMENT" | "PACKAGE" | "FOOD" | "FRAGILE" | "OTHER";

export function calculateFare(distanceKm: number, weightKg: number, parcelType: ParcelType = "PACKAGE") {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) throw new Error("Distance must be a non-negative number");
  if (!Number.isFinite(weightKg) || weightKg <= 0) throw new Error("Weight must be a positive number");
  const parcelMultiplier = parcelType === "FRAGILE" ? 1.2 : parcelType === "FOOD" ? 1.1 : 1;
  return Math.round((49 + distanceKm * 12 + weightKg * 3) * parcelMultiplier);
}
