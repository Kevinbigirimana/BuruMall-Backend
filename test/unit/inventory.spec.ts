/**
 * Unit tests for inventory business rules.
 * Tests reservation, release, and confirmation logic.
 */

interface Inventory {
  availableQuantity: number;
  reservedQuantity: number;
  soldQuantity: number;
}

function reserveStock(inventory: Inventory, quantity: number): Inventory {
  if (inventory.availableQuantity < quantity) {
    throw new Error(`Insufficient stock. Available: ${inventory.availableQuantity}`);
  }
  return {
    ...inventory,
    availableQuantity: inventory.availableQuantity - quantity,
    reservedQuantity: inventory.reservedQuantity + quantity,
  };
}

function releaseStock(inventory: Inventory, quantity: number): Inventory {
  return {
    ...inventory,
    availableQuantity: inventory.availableQuantity + quantity,
    reservedQuantity: Math.max(0, inventory.reservedQuantity - quantity),
  };
}

function confirmSold(inventory: Inventory, quantity: number): Inventory {
  return {
    ...inventory,
    reservedQuantity: Math.max(0, inventory.reservedQuantity - quantity),
    soldQuantity: inventory.soldQuantity + quantity,
  };
}

describe('Inventory', () => {
  const baseInventory: Inventory = {
    availableQuantity: 10,
    reservedQuantity: 0,
    soldQuantity: 0,
  };

  describe('reserveStock', () => {
    it('should reduce available and increase reserved', () => {
      const result = reserveStock(baseInventory, 3);
      expect(result.availableQuantity).toBe(7);
      expect(result.reservedQuantity).toBe(3);
      expect(result.soldQuantity).toBe(0);
    });

    it('should allow reserving exact available quantity', () => {
      const result = reserveStock(baseInventory, 10);
      expect(result.availableQuantity).toBe(0);
      expect(result.reservedQuantity).toBe(10);
    });

    it('should throw when reserving more than available', () => {
      expect(() => reserveStock(baseInventory, 11)).toThrow('Insufficient stock');
    });

    it('should throw when available is zero', () => {
      const emptyInventory = { ...baseInventory, availableQuantity: 0 };
      expect(() => reserveStock(emptyInventory, 1)).toThrow('Insufficient stock');
    });

    it('should not affect soldQuantity', () => {
      const result = reserveStock({ ...baseInventory, soldQuantity: 5 }, 2);
      expect(result.soldQuantity).toBe(5);
    });
  });

  describe('releaseStock', () => {
    it('should increase available and decrease reserved on cancellation', () => {
      const reserved = { availableQuantity: 7, reservedQuantity: 3, soldQuantity: 0 };
      const result = releaseStock(reserved, 3);
      expect(result.availableQuantity).toBe(10);
      expect(result.reservedQuantity).toBe(0);
    });

    it('should handle partial release', () => {
      const reserved = { availableQuantity: 5, reservedQuantity: 5, soldQuantity: 0 };
      const result = releaseStock(reserved, 2);
      expect(result.availableQuantity).toBe(7);
      expect(result.reservedQuantity).toBe(3);
    });
  });

  describe('confirmSold', () => {
    it('should reduce reserved and increase sold on delivery', () => {
      const reserved = { availableQuantity: 7, reservedQuantity: 3, soldQuantity: 2 };
      const result = confirmSold(reserved, 3);
      expect(result.reservedQuantity).toBe(0);
      expect(result.soldQuantity).toBe(5);
      expect(result.availableQuantity).toBe(7);
    });
  });

  describe('full flow', () => {
    it('should correctly track through reserve → confirm lifecycle', () => {
      let inv = baseInventory;

      // Customer places order for 4
      inv = reserveStock(inv, 4);
      expect(inv.availableQuantity).toBe(6);
      expect(inv.reservedQuantity).toBe(4);

      // Order delivered
      inv = confirmSold(inv, 4);
      expect(inv.reservedQuantity).toBe(0);
      expect(inv.soldQuantity).toBe(4);
      expect(inv.availableQuantity).toBe(6);
    });

    it('should correctly track reserve → cancel lifecycle', () => {
      let inv = baseInventory;

      inv = reserveStock(inv, 3);
      expect(inv.availableQuantity).toBe(7);

      // Order cancelled
      inv = releaseStock(inv, 3);
      expect(inv.availableQuantity).toBe(10);
      expect(inv.reservedQuantity).toBe(0);
      expect(inv.soldQuantity).toBe(0);
    });

    it('should prevent overselling with concurrent reservations', () => {
      let inv = baseInventory; // 10 available

      inv = reserveStock(inv, 8);
      expect(() => reserveStock(inv, 3)).toThrow('Insufficient stock');
    });
  });
});
