export const customerOrderStatuses = [
  "pending",
  "preparing",
  "delivered",
  "cancelled",
] as const;

export type CustomerOrderStatus = (typeof customerOrderStatuses)[number];

export type CustomerOrderItem = {
  product_id: string;
  name: string;
  quantity: number;
  unit_price: number;
};

export type CustomerOrder = {
  id: string;
  customer_id: string;
  reservation_id: string | null;
  items: CustomerOrderItem[];
  total_amount: number;
  notes: string | null;
  status: CustomerOrderStatus;
  created_at: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isCustomerOrderStatus(
  value: unknown
): value is CustomerOrderStatus {
  return (
    typeof value === "string" &&
    customerOrderStatuses.some((status) => status === value)
  );
}

function parseCustomerOrderItem(value: unknown): CustomerOrderItem | null {
  if (!isRecord(value)) return null;

  const { product_id, name, quantity, unit_price } = value;
  if (
    typeof product_id !== "string" ||
    typeof name !== "string" ||
    typeof quantity !== "number" ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    typeof unit_price !== "number" ||
    !Number.isFinite(unit_price) ||
    unit_price < 0
  ) {
    return null;
  }

  return { product_id, name, quantity, unit_price };
}

function parseCustomerOrder(value: unknown): CustomerOrder | null {
  if (!isRecord(value) || !Array.isArray(value.items)) return null;

  const items: CustomerOrderItem[] = [];
  for (const rawItem of value.items) {
    const item = parseCustomerOrderItem(rawItem);
    if (!item) return null;
    items.push(item);
  }

  if (
    typeof value.total_amount !== "number" &&
    typeof value.total_amount !== "string"
  ) {
    return null;
  }

  const totalAmount = Number(value.total_amount);
  if (
    typeof value.id !== "string" ||
    typeof value.customer_id !== "string" ||
    (value.reservation_id !== null &&
      typeof value.reservation_id !== "string") ||
    !Number.isFinite(totalAmount) ||
    (value.notes !== null && typeof value.notes !== "string") ||
    !isCustomerOrderStatus(value.status) ||
    typeof value.created_at !== "string"
  ) {
    return null;
  }

  return {
    id: value.id,
    customer_id: value.customer_id,
    reservation_id: value.reservation_id,
    items,
    total_amount: totalAmount,
    notes: value.notes,
    status: value.status,
    created_at: value.created_at,
  };
}

export function parseCustomerOrders(value: unknown): CustomerOrder[] | null {
  if (!Array.isArray(value)) return null;

  const orders: CustomerOrder[] = [];
  for (const rawOrder of value) {
    const order = parseCustomerOrder(rawOrder);
    if (!order) return null;
    orders.push(order);
  }

  return orders;
}
