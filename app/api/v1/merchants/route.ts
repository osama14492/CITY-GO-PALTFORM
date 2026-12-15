import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function boundedInteger(value: string | null, fallback: number, min: number, max: number): number {
  if (value === null || !/^\d+$/.test(value)) return fallback;
  return Math.min(max, Math.max(min, Number(value)));
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const page = boundedInteger(params.get("page"), 1, 1, 100000);
  const pageSize = boundedInteger(params.get("pageSize"), 20, 1, 50);
  const query = (params.get("q") ?? "").trim().slice(0, 80);
  if (query.length > 0 && query.length < 2) {
    return NextResponse.json({ error: "SEARCH_QUERY_TOO_SHORT" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const where = {
    status: "ACTIVE" as const,
    ...(query ? {
      OR: [
        { displayName: { contains: query, mode: "insensitive" as const } },
        { legalName: { contains: query, mode: "insensitive" as const } },
      ],
    } : {}),
  };

  try {
    const [total, merchants] = await prisma.$transaction([
      prisma.merchant.count({ where }),
      prisma.merchant.findMany({
        where,
        select: { id: true, displayName: true, slug: true, logoUrl: true },
        orderBy: [{ displayName: "asc" }, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return NextResponse.json({
      data: merchants,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } });
  } catch {
    return NextResponse.json({ error: "CATALOG_TEMPORARILY_UNAVAILABLE" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
