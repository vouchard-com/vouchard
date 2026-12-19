import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireWorkspace } from "@/lib/scope";

export async function GET(req: NextRequest) {
  try {
    const { workspaceId } = await requireWorkspace();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || "open";

    const conflicts = await prisma.conflict.findMany({
      where: { workspaceId, status },
      include: { claim: { select: { id: true, statement: true, domain: true } } },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json(conflicts);
  } catch (err) {
    return handleApiError(err);
  }
}
