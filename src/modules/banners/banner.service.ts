import { prisma } from '../../config/database';
import { AppError } from '../../utils/AppError';
import { invalidateMegaMenuCache } from '../categories/megaMenuCache';

export interface BannerInput {
  name?: string | null;
  eyebrow?: string | null;
  title: string;
  highlightTitle?: string | null;
  subtitle?: string | null;
  image: string;
  mobileImage?: string | null;
  altText?: string | null;
  ctaText?: string | null;
  link?: string | null;
  badgeLabel?: string | null;
  badgeValue?: string | null;
  badgeSubtext?: string | null;
  position?: string;
  startDate?: string | Date | null;
  endDate?: string | Date | null;
  sortOrder?: number;
  isActive?: boolean;
}

const parseOptionalDate = (value?: string | Date | null): Date | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError('Invalid date format', 400);
  }
  return date;
};

export const bannerService = {
  async getAllBanners(filters?: { position?: string; isActive?: boolean; search?: string }) {
    const where: any = {};
    if (filters?.position) {
      where.position = filters.position;
    }
    if (typeof filters?.isActive === 'boolean') {
      where.isActive = filters.isActive;
    }
    if (filters?.search) {
      where.OR = [
        { name: { contains: filters.search } },
        { title: { contains: filters.search } },
        { highlightTitle: { contains: filters.search } },
        { subtitle: { contains: filters.search } },
      ];
    }

    return prisma.banner.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  },

  async getActiveBanners(position = 'HOME_HERO') {
    const now = new Date();
    return prisma.banner.findMany({
      where: {
        position,
        isActive: true,
        AND: [
          { OR: [{ startDate: null }, { startDate: { lte: now } }] },
          { OR: [{ endDate: null }, { endDate: { gte: now } }] },
        ],
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  },

  async getBannerById(id: string) {
    const banner = await prisma.banner.findUnique({ where: { id } });
    if (!banner) {
      throw new AppError('Banner not found', 404);
    }
    return banner;
  },

  async createBanner(data: BannerInput) {
    if (!data.title?.trim()) {
      throw new AppError('Banner headline/title is required', 400);
    }
    if (!data.image?.trim()) {
      throw new AppError('Desktop banner image is required', 400);
    }

    const startDate = parseOptionalDate(data.startDate) ?? null;
    const endDate = parseOptionalDate(data.endDate) ?? null;
    if (startDate && endDate && endDate < startDate) {
      throw new AppError('End date must be after start date', 400);
    }

    let sortOrder = data.sortOrder;
    if (sortOrder === undefined || Number.isNaN(Number(sortOrder))) {
      const count = await prisma.banner.count({
        where: { position: data.position || 'HOME_HERO' },
      });
      sortOrder = count + 1;
    }

    const created = await prisma.banner.create({
      data: {
        name: data.name?.trim() || data.title.trim(),
        eyebrow: data.eyebrow?.trim() || 'TECH PLANET',
        title: data.title.trim(),
        highlightTitle: data.highlightTitle?.trim() || null,
        subtitle: data.subtitle?.trim() || null,
        image: data.image.trim(),
        mobileImage: data.mobileImage?.trim() || null,
        altText: data.altText?.trim() || data.title.trim(),
        ctaText: data.ctaText?.trim() || 'Shop Now',
        link: data.link?.trim() || '/products',
        badgeLabel: data.badgeLabel?.trim() || null,
        badgeValue: data.badgeValue?.trim() || null,
        badgeSubtext: data.badgeSubtext?.trim() || null,
        position: data.position || 'HOME_HERO',
        startDate,
        endDate,
        sortOrder: Number(sortOrder),
        isActive: data.isActive ?? true,
      },
    });
    invalidateMegaMenuCache();
    return created;
  },

  async updateBanner(id: string, data: Partial<BannerInput>) {
    await this.getBannerById(id);

    const startDate = parseOptionalDate(data.startDate);
    const endDate = parseOptionalDate(data.endDate);
    if (startDate && endDate && endDate < startDate) {
      throw new AppError('End date must be after start date', 400);
    }

    const updateData: any = {};
    if (data.name !== undefined) updateData.name = data.name?.trim() || null;
    if (data.eyebrow !== undefined) updateData.eyebrow = data.eyebrow?.trim() || 'TECH PLANET';
    if (data.title !== undefined) updateData.title = data.title.trim();
    if (data.highlightTitle !== undefined) updateData.highlightTitle = data.highlightTitle?.trim() || null;
    if (data.subtitle !== undefined) updateData.subtitle = data.subtitle?.trim() || null;
    if (data.image !== undefined) updateData.image = data.image.trim();
    if (data.mobileImage !== undefined) updateData.mobileImage = data.mobileImage?.trim() || null;
    if (data.altText !== undefined) updateData.altText = data.altText?.trim() || null;
    if (data.ctaText !== undefined) updateData.ctaText = data.ctaText?.trim() || 'Shop Now';
    if (data.link !== undefined) updateData.link = data.link?.trim() || '/products';
    if (data.badgeLabel !== undefined) updateData.badgeLabel = data.badgeLabel?.trim() || null;
    if (data.badgeValue !== undefined) updateData.badgeValue = data.badgeValue?.trim() || null;
    if (data.badgeSubtext !== undefined) updateData.badgeSubtext = data.badgeSubtext?.trim() || null;
    if (data.position !== undefined) updateData.position = data.position;
    if (startDate !== undefined) updateData.startDate = startDate;
    if (endDate !== undefined) updateData.endDate = endDate;
    if (data.sortOrder !== undefined) updateData.sortOrder = Number(data.sortOrder);
    if (data.isActive !== undefined) updateData.isActive = Boolean(data.isActive);

    const updated = await prisma.banner.update({
      where: { id },
      data: updateData,
    });
    invalidateMegaMenuCache();
    return updated;
  },

  async deleteBanner(id: string) {
    await this.getBannerById(id);
    await prisma.banner.delete({ where: { id } });
    invalidateMegaMenuCache();
  },

  async duplicateBanner(id: string) {
    const existing = await this.getBannerById(id);
    const count = await prisma.banner.count({ where: { position: existing.position } });
    return prisma.banner.create({
      data: {
        name: `${existing.name || existing.title} (Copy)`,
        eyebrow: existing.eyebrow,
        title: existing.title,
        highlightTitle: existing.highlightTitle,
        subtitle: existing.subtitle,
        image: existing.image,
        mobileImage: existing.mobileImage,
        altText: existing.altText,
        ctaText: existing.ctaText,
        link: existing.link,
        badgeLabel: existing.badgeLabel,
        badgeValue: existing.badgeValue,
        badgeSubtext: existing.badgeSubtext,
        position: existing.position,
        startDate: existing.startDate,
        endDate: existing.endDate,
        sortOrder: count + 1,
        isActive: false,
      },
    });
  },

  async reorderBanners(orderedIds: string[]) {
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      throw new AppError('orderedIds array is required', 400);
    }
    await prisma.$transaction(
      orderedIds.map((id, index) =>
        prisma.banner.update({
          where: { id },
          data: { sortOrder: index + 1 },
        })
      )
    );
  },
};
