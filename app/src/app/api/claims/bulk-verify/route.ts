import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError, handleApiError, requireWorkspace } from "@/lib/scope";

export async function POST(req: NextRequest) {
  try {
    const { workspaceId, email } = await requireWorkspace();
    const { claimIds } = await req.json();
    if (!Array.isArray(claimIds) || claimIds.length === 0) {
      throw new ApiError(400, "claimIds must be a non-empty array", "validation_error");
    }

    const claims = await prisma.claim.findMany({
      where: { id: { in: claimIds }, workspaceId, approvalStatus: "approved" },
      include: { conflicts: { where: { status: "open" } } },
    });

    const conflicted = claims.find((c) => c.conflicts.length > 0);
    if (conflicted) {
      throw new ApiError(
        400,
        `Claim "${conflicted.statement.slice(0, 40)}" has an open conflict and cannot be bulk-verified`,
        "open_conflict"
      );
    }

    const now = new Date();
    for (const c of claims) {
      await prisma.claim.update({
        where: { id: c.id },
        data: { status: "fresh", staleReason: null, staleDetail: undefined, lastVerifiedAt: now },
      });
      await prisma.verificationEvent.create({
        data: { claimId: c.id, actorEmail: email, action: "verify", note: "Bulk verified" },
      });
    }

    return NextResponse.json({ verified: claims.length });
  } catch (err) {
    return handleApiError(err);
  }
}
