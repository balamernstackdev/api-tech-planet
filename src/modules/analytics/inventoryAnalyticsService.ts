import { prisma } from '../../config/database';
import { AnalyticsService } from './analytics.service';
import { Prisma } from '@prisma/client';

export class InventoryAnalyticsService extends AnalyticsService {
  
  static async getInventoryMetrics() {
    const inv = await prisma.warehouseInventory.findMany({
      include: {
        product: true,
        warehouse: true
      }
    });

    let totalValue = new Prisma.Decimal(0);
    let unitsInStock = 0;
    let lowStock = 0;
    let outOfStock = 0;

    const tableData = inv.map(i => {
      const val = new Prisma.Decimal(i.availableQuantity).mul(i.product.sellingPrice).mul(0.6); // Approximation using 60% of price as cost
      totalValue = totalValue.plus(val);
      unitsInStock += i.availableQuantity;
      if (i.availableQuantity === 0) outOfStock++;
      else if (i.availableQuantity < 10) lowStock++;

      return {
        sku: i.product.sku,
        product: i.product.name,
        warehouse: i.warehouse.name,
        quantity: i.availableQuantity,
        value: val
      };
    });

    return {
      metrics: {
        totalValue,
        unitsInStock,
        lowStock,
        outOfStock
      },
      table: tableData.sort((a, b) => b.value.comparedTo(a.value))
    };
  }
}
