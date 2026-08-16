/**
 * Generates a unique, readable order number.
 * Format: BUR-YYYYMMDD-XXXXX
 * Example: BUR-20260815-A3F9K
 */
export function generateOrderNumber(): string {
  const date = new Date();
  const datePart = date.toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = Math.random().toString(36).toUpperCase().substring(2, 7);
  return `BUR-${datePart}-${randomPart}`;
}
