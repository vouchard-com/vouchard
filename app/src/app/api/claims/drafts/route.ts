import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireWorkspace } from "@/lib/scope";

export async function GET(req: NextRequest) {
  try {
    const { workspaceId } = await requireWorkspace();
    const { searchParams } = new URL(req.url);
    const domain = searchParams.get("domain");
    const sourceKind = searchParams.get("sourceKind");

    const drafts = await prisma.claim.findMany({
      where: {
        workspaceId,
        approvalStatus: "draft",
        ...(domain ? { domain } : {}),
        ...(sourceKind ? { sourceKind } : {}),
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json(drafts);
  } catch (err) {
    return handleApiError(err);
  }
}
