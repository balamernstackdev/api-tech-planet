import { prisma } from '../../config/database';
import { Prisma } from '@prisma/client';

export interface AnalyticsFilter {
  startDate: Date;
  endDate: Date;
  category?: string;
  product?: string;
  brand?: string;
  customer?: string;
  warehouse?: string;
}

export class AnalyticsService {
  
  protected static getDateFilter(startDate: Date, endDate: Date) {
    return {
      gte: startDate,
      lte: endDate
    };
  }
}
