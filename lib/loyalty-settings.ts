export type LoyaltySettings = {
  id: number;
  spend_unit_lsy: number;
  points_per_unit: number;
  reward_description: string;
  is_active: boolean;
  updated_at: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseLoyaltySettings(
  value: unknown
): LoyaltySettings | null {
  if (!isRecord(value)) return null;

  const updatedAt = value.updated_at;
  if (
    typeof value.id !== "number" ||
    !Number.isSafeInteger(value.id) ||
    typeof value.spend_unit_lsy !== "number" ||
    !Number.isSafeInteger(value.spend_unit_lsy) ||
    value.spend_unit_lsy < 1 ||
    typeof value.points_per_unit !== "number" ||
    !Number.isSafeInteger(value.points_per_unit) ||
    value.points_per_unit < 1 ||
    typeof value.reward_description !== "string" ||
    typeof value.is_active !== "boolean" ||
    (updatedAt !== null && typeof updatedAt !== "string")
  ) {
    return null;
  }

  return {
    id: value.id,
    spend_unit_lsy: value.spend_unit_lsy,
    points_per_unit: value.points_per_unit,
    reward_description: value.reward_description,
    is_active: value.is_active,
    updated_at: updatedAt,
  };
}
