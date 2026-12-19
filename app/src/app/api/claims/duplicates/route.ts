import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireWorkspace } from "@/lib/scope";
import { coreDetectDuplicates } from "@/lib/core-client";

export async function GET(req: NextRequest) {
  try {
    const { workspaceId } = await requireWorkspace();
    const { searchParams } = new URL(req.url);
    const statement = (searchParams.get("statement") || "").trim();
    if (statement.length < 5) {
      return NextResponse.json([]);
    }

    const existing = await prisma.claim.findMany({
      where: { workspaceId, status: { not: "retired" } },
      select: { id: true, statement: true },
    });
    const res = await coreDetectDuplicates(statement, existing);
    return NextResponse.json(res.matches);
  } catch (err) {
    return handleApiError(err);
  }
}
