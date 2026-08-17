import { generateOrderNumber } from '../../src/common/utils/order-number.util';

describe('generateOrderNumber', () => {
  it('should start with BUR-', () => {
    const num = generateOrderNumber();
    expect(num).toMatch(/^BUR-/);
  });

  it('should have correct format BUR-YYYYMMDD-XXXXX', () => {
    const num = generateOrderNumber();
    expect(num).toMatch(/^BUR-\d{8}-[A-Z0-9]{5}$/);
  });

  it('should generate unique numbers', () => {
    const numbers = new Set<string>();
    for (let i = 0; i < 100; i++) {
      numbers.add(generateOrderNumber());
    }
    // All should be unique (random suffix makes collision extremely unlikely)
    expect(numbers.size).toBe(100);
  });

  it('should include current date', () => {
    const num = generateOrderNumber();
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    expect(num).toContain(today);
  });
});
