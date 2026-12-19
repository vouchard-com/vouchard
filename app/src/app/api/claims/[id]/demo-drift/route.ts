import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError, handleApiError, requireWorkspace } from "@/lib/scope";

export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { workspaceId } = await requireWorkspace();
    const claim = await prisma.claim.findFirst({ where: { id: params.id, workspaceId } });
    if (!claim) throw new ApiError(404, "Claim not found", "not_found");

    const updated = await prisma.claim.update({
      where: { id: claim.id },
      data: {
        status: "stale",
        staleReason: "demo_drift",
        staleDetail: { simulated: true, note: "Simulated upstream change" } as object,
      },
    });

    const driftRecord = await prisma.driftRecord.create({
      data: {
        workspaceId,
        claimId: claim.id,
        artifactId: "demo",
        changeType: "demo",
        severity: "medium",
        detail: { simulated: true } as object,
      },
    });

    return NextResponse.json({ claim: updated, driftRecord });
  } catch (err) {
    return handleApiError(err);
  }
}
