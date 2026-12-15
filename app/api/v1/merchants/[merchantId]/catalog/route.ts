import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ merchantId: string }> },
) {
  const { merchantId } = await context.params;
  if (!UUID_PATTERN.test(merchantId)) {
    return NextResponse.json({ error: "INVALID_MERCHANT_ID" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const merchant = await prisma.merchant.findFirst({
      where: { id: merchantId, status: "ACTIVE" },
      select: {
        id: true,
        displayName: true,
        slug: true,
        logoUrl: true,
        coverUrl: true,
        openingHours: true,
        serviceAreas: { where: { isActive: true }, select: { id: true, name: true, city: true, boundary: true } },
        products: {
          where: { status: "ACTIVE" },
          select: {
            id: true,
            categoryId: true,
            nameAr: true,
            nameEn: true,
            description: true,
            priceMinor: true,
            currency: true,
            category: { select: { id: true, nameAr: true, nameEn: true, sortOrder: true } },
          },
          orderBy: [{ nameEn: "asc" }, { id: "asc" }],
        },
      },
    });

    if (!merchant) {
      return NextResponse.json({ error: "MERCHANT_NOT_FOUND" }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }

    const categories = new Map<string, { id: string; nameAr: string; nameEn: string; sortOrder: number }>();
    for (const product of merchant.products) {
      if (product.category) categories.set(product.category.id, product.category);
    }

    const configuredFee = process.env.CITYGO_DELIVERY_FEE_MINOR;
    const deliveryFeeConfigured = typeof configuredFee === "string" && /^\d{1,15}$/.test(configuredFee);
    const deliveryAvailable = deliveryFeeConfigured && merchant.serviceAreas.some((area) => area.boundary !== null);

    return NextResponse.json({
      deliveryAvailable,
      merchant: { id: merchant.id, displayName: merchant.displayName, slug: merchant.slug, logoUrl: merchant.logoUrl, coverUrl: merchant.coverUrl, openingHours: merchant.openingHours, serviceAreas: merchant.serviceAreas.map(({ id, name, city }) => ({ id, name, city })) },
      categories: [...categories.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.nameEn.localeCompare(b.nameEn)),
      products: merchant.products.map(({ priceMinor, ...product }) => ({
        ...product,
        priceMinor: priceMinor.toString(),
      })),
    }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } });
  } catch {
    return NextResponse.json({ error: "CATALOG_TEMPORARILY_UNAVAILABLE" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
