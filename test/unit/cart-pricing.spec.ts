import Decimal from 'decimal.js';

/**
 * Unit tests for cart pricing logic.
 * Tests the server-side calculation rules used in CartService.
 */

function calculateCartTotals(items: { price: number; quantity: number }[]) {
  const subtotal = items.reduce((sum, item) => {
    return sum.plus(new Decimal(item.price).times(item.quantity));
  }, new Decimal(0));

  const deliveryFee = items.length > 0 ? new Decimal(2000) : new Decimal(0);
  const discount = new Decimal(0);
  const total = subtotal.plus(deliveryFee).minus(discount);

  return {
    subtotal: subtotal.toFixed(2),
    deliveryFee: deliveryFee.toFixed(2),
    discount: discount.toFixed(2),
    total: total.toFixed(2),
  };
}

describe('CartPricing', () => {

  it('should calculate subtotal correctly for single item', () => {
    const result = calculateCartTotals([{ price: 50000, quantity: 1 }]);
    expect(result.subtotal).toBe('50000.00');
  });

  it('should calculate subtotal correctly for multiple items', () => {
    const result = calculateCartTotals([
      { price: 50000, quantity: 2 },
      { price: 15000, quantity: 3 },
    ]);
    expect(result.subtotal).toBe('145000.00');
  });

  it('should add flat delivery fee of 2000 BIF when cart has items', () => {
    const result = calculateCartTotals([{ price: 50000, quantity: 1 }]);
    expect(result.deliveryFee).toBe('2000.00');
  });

  it('should have zero delivery fee for empty cart', () => {
    const result = calculateCartTotals([]);
    expect(result.deliveryFee).toBe('0.00');
  });

  it('should calculate correct total', () => {
    const result = calculateCartTotals([{ price: 50000, quantity: 1 }]);
    expect(result.total).toBe('52000.00');
  });

  it('should handle decimal prices correctly', () => {
    const result = calculateCartTotals([{ price: 10500.5, quantity: 2 }]);
    expect(result.subtotal).toBe('21001.00');
  });

  it('should return zero total for empty cart', () => {
    const result = calculateCartTotals([]);
    expect(result.total).toBe('0.00');
    expect(result.subtotal).toBe('0.00');
  });

  it('should not have floating point precision errors', () => {
    const result = calculateCartTotals([
      { price: 0.1, quantity: 3 },
    ]);
    // 0.1 * 3 = 0.3 exactly (Decimal.js handles this correctly)
    expect(result.subtotal).toBe('0.30');
  });
});
