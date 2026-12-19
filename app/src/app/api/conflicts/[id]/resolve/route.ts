import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError, handleApiError, requireWorkspace } from "@/lib/scope";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { workspaceId, email } = await requireWorkspace();
    const conflict = await prisma.conflict.findFirst({
      where: { id: params.id, workspaceId },
    });
    if (!conflict) throw new ApiError(404, "Conflict not found", "not_found");

    const { resolution } = await req.json();
    const validRes = ["accepted_claim", "accepted_artifact", "edited", "dismissed"];
    if (!validRes.includes(resolution)) {
      throw new ApiError(400, "Invalid resolution", "validation_error");
    }

    const updated = await prisma.conflict.update({
      where: { id: conflict.id },
      data: {
        status: resolution === "dismissed" ? "dismissed" : "resolved",
        resolution,
        resolvedBy: email,
        resolvedAt: new Date(),
      },
    });

    await prisma.verificationEvent.create({
      data: {
        claimId: conflict.claimId,
        actorEmail: email,
        action: "resolve_conflict",
        note: `Resolution: ${resolution}`,
      },
    });

    return NextResponse.json(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
