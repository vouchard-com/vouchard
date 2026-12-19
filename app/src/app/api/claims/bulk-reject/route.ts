import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError, handleApiError, requireWorkspace } from "@/lib/scope";

export async function POST(req: NextRequest) {
  try {
    const { workspaceId } = await requireWorkspace();
    const { claimIds } = await req.json();
    if (!Array.isArray(claimIds) || claimIds.length === 0) {
      throw new ApiError(400, "claimIds must be non-empty", "validation_error");
    }

    const res = await prisma.claim.updateMany({
      where: { workspaceId, approvalStatus: "draft", id: { in: claimIds } },
      data: { approvalStatus: "rejected" },
    });

    return NextResponse.json({ rejected: res.count });
  } catch (err) {
    return handleApiError(err);
  }
}
