import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export interface ShippingAddress {
  country?: string;
  state?: string;
  city?: string;
  pincode?: string;
}

export class ShippingService {
  /**
   * Find the applicable shipping zone for an address
   */
  public async getZoneForAddress(address: ShippingAddress) {
    return getZoneForAddress(address);
  }

  /**
   * Get available shipping options for an address and order subtotal
   */
  public async getAvailableMethods(address: ShippingAddress, subtotal: number) {
    const zone = await getZoneForAddress(address);
    if (!zone) return [];

    const rates = await prisma.shippingRate.findMany({
      where: {
        zoneId: zone.id,
        isActive: true,
        minOrderValue: { lte: subtotal },
      },
      include: {
        method: true
      }
    });

    const validRates = rates.filter(r => r.maxOrderValue === null || r.maxOrderValue >= subtotal);

    const optionsMap = new Map();

    for (const rate of validRates) {
      if (!rate.method.isActive) continue;
      
      const existing = optionsMap.get(rate.method.code);
      if (!existing || existing.rate > rate.rate) {
        const today = new Date();
        const minDate = new Date(today);
        minDate.setDate(minDate.getDate() + rate.method.estimatedMinDays);
        const maxDate = new Date(today);
        maxDate.setDate(maxDate.getDate() + rate.method.estimatedMaxDays);
        
        optionsMap.set(rate.method.code, {
          id: rate.method.id,
          code: rate.method.code,
          name: rate.method.name,
          description: rate.method.description,
          price: rate.rate,
          estimatedDeliveryFrom: minDate,
          estimatedDeliveryTo: maxDate
        });
      }
    }

    return Array.from(optionsMap.values());
  }

  /**
   * Calculate shipping for checkout payload
   */
  public async calculateShipping(subtotal: number, deliveryMethodCode: string, address: ShippingAddress) {
    const options = await this.getAvailableMethods(address, subtotal);
    const selected = options.find(o => o.code === deliveryMethodCode);
    
    if (!selected) {
      throw new Error('Invalid or unavailable shipping method for this location/order.');
    }
    
    return {
      shippingAmount: selected.price,
      methodName: selected.name,
      estimatedDeliveryFrom: selected.estimatedDeliveryFrom,
      estimatedDeliveryTo: selected.estimatedDeliveryTo
    };
  }
}

async function getZoneForAddress(address: ShippingAddress) {
  const zones = await prisma.shippingZone.findMany({
    where: { isActive: true },
    include: { regions: true }
  });

  for (const zone of zones) {
    for (const region of zone.regions) {
      if (
        (!region.country || region.country === address.country) &&
        (!region.state || region.state === address.state) &&
        (!region.city || region.city === address.city) &&
        (!region.postalCode || region.postalCode === address.pincode)
      ) {
        return zone;
      }
    }
  }
  return zones.length > 0 ? zones[0] : null;
}

export const shippingService = new ShippingService();
