export const loyaltyRewardSelect =
  "id, title, description, points_cost, is_active, sort_order, created_at";

export type LoyaltyRewardFields = {
  id: string;
  title: string;
  description: string | null;
  points_cost: number;
  is_active: boolean;
};

export type LoyaltyReward = LoyaltyRewardFields & {
  sort_order: number;
  created_at: string;
};

export type LoyaltyRedemption = {
  id: string;
  customer_id: string;
  reward_id: string;
  reward_title: string;
  points_spent: number;
  status: string;
  created_at: string;
};

export type LoyaltyRedemptionResult = {
  redemption_id: string;
  points_spent: number;
  remaining_points: number;
  reward_title: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPointsCost(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 10
  );
}

function parseRewardFieldsInternal(
  value: unknown
): LoyaltyRewardFields | null {
  if (!isRecord(value)) return null;

  const { id, title, description, points_cost, is_active } = value;
  if (
    typeof id !== "string" ||
    !id ||
    typeof title !== "string" ||
    !title.trim() ||
    (description !== null && typeof description !== "string") ||
    !isPointsCost(points_cost) ||
    typeof is_active !== "boolean"
  ) {
    return null;
  }

  return { id, title, description, points_cost, is_active };
}

export function parseLoyaltyReward(value: unknown): LoyaltyReward | null {
  if (!isRecord(value)) return null;

  const fields = parseRewardFieldsInternal(value);
  const { sort_order, created_at } = value;
  if (
    !fields ||
    typeof sort_order !== "number" ||
    !Number.isSafeInteger(sort_order) ||
    typeof created_at !== "string"
  ) {
    return null;
  }

  return { ...fields, sort_order, created_at };
}

export function parseLoyaltyRewardFields(
  value: unknown
): LoyaltyRewardFields | null {
  return parseRewardFieldsInternal(value);
}

export function parseLoyaltyRewards(value: unknown): LoyaltyReward[] | null {
  if (!Array.isArray(value)) return null;

  const rewards: LoyaltyReward[] = [];
  for (const rawReward of value) {
    const reward = parseLoyaltyReward(rawReward);
    if (!reward) return null;
    rewards.push(reward);
  }

  return rewards;
}

export function parseLoyaltyRedemptions(
  value: unknown
): LoyaltyRedemption[] | null {
  if (!Array.isArray(value)) return null;

  const redemptions: LoyaltyRedemption[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;

    const {
      id,
      customer_id,
      reward_id,
      reward_title,
      points_spent,
      status,
      created_at,
    } = item;
    if (
      typeof id !== "string" ||
      !id ||
      typeof customer_id !== "string" ||
      !customer_id ||
      typeof reward_id !== "string" ||
      !reward_id ||
      typeof reward_title !== "string" ||
      !reward_title.trim() ||
      !isPointsCost(points_spent) ||
      typeof status !== "string" ||
      !status.trim() ||
      typeof created_at !== "string"
    ) {
      return null;
    }

    redemptions.push({
      id,
      customer_id,
      reward_id,
      reward_title,
      points_spent,
      status,
      created_at,
    });
  }

  return redemptions;
}

export function parseLoyaltyRedemptionResult(
  value: unknown
): LoyaltyRedemptionResult | null {
  if (!isRecord(value)) return null;

  const { redemption_id, points_spent, remaining_points, reward_title } = value;
  if (
    typeof redemption_id !== "string" ||
    !redemption_id ||
    !isPointsCost(points_spent) ||
    typeof remaining_points !== "number" ||
    !Number.isSafeInteger(remaining_points) ||
    remaining_points < 0 ||
    typeof reward_title !== "string" ||
    !reward_title.trim()
  ) {
    return null;
  }

  return { redemption_id, points_spent, remaining_points, reward_title };
}
