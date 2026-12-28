export const bookingTransitions: Record<string, readonly string[]> = {
  PENDING: ["SEARCHING", "ASSIGNED", "CANCELLED"],
  SEARCHING: ["ASSIGNED", "CANCELLED"],
  ASSIGNED: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["PICKED_UP", "CANCELLED"],
  PICKED_UP: ["IN_TRANSIT", "CANCELLED"],
  IN_TRANSIT: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: []
};

export function canTransition(current: string, next: string) {
  return bookingTransitions[current]?.includes(next) ?? false;
}
