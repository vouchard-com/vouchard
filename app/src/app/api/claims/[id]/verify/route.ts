import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError, handleApiError, requireWorkspace } from "@/lib/scope";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { workspaceId, email } = await requireWorkspace();
    const claim = await prisma.claim.findFirst({
      where: { id: params.id, workspaceId },
      include: {
        conflicts: { where: { status: "open" }, take: 1 },
        drifts: { orderBy: { detectedAt: "desc" }, take: 1 },
      },
    });
    if (!claim) throw new ApiError(404, "Claim not found", "not_found");
    if (claim.approvalStatus === "draft") {
      throw new ApiError(400, "Draft claims must be approved before verifying", "draft_not_approved");
    }

    const body = await req.json().catch(() => ({}));
    const resolution = body.resolution as string | undefined;
    const note = body.note ? String(body.note) : null;
    const openConflict = claim.conflicts[0];

    if (openConflict && !resolution) {
      return NextResponse.json(
        { error: "open_conflict", conflict: openConflict },
        { status: 409 }
      );
    }

    let updatedStatement = claim.statement;
    if (openConflict && resolution) {
      const ev = openConflict.evidence as Record<string, unknown>;
      if (resolution === "accepted_artifact" && ev.claimValue != null && ev.artifactValue != null) {
        updatedStatement = claim.statement.replace(
          String(ev.claimValue),
          String(ev.artifactValue)
        );
      }
      await prisma.conflict.update({
        where: { id: openConflict.id },
        data: {
          status: "resolved",
          resolution,
          resolvedBy: email,
          resolvedAt: new Date(),
        },
      });
      await prisma.verificationEvent.create({
        data: {
          claimId: claim.id,
          actorEmail: email,
          action: "resolve_conflict",
          note: `Resolution: ${resolution}`,
        },
      });
    }

    const now = new Date();
    const updated = await prisma.claim.update({
      where: { id: claim.id },
      data: {
        statement: updatedStatement,
        lastVerifiedAt: now,
        status: "fresh",
        staleReason: null,
        staleDetail: undefined,
      },
    });

    const lastDrift = claim.drifts[0];
    if (
      lastDrift &&
      !lastDrift.autoVerified &&
      (lastDrift.changeType === "numeric" || lastDrift.changeType === "definition_changed") &&
      updatedStatement === claim.statement
    ) {
      await prisma.driftRecord.update({
        where: { id: lastDrift.id },
        data: { verifiedWithoutEdit: true },
      });
    }

    const event = await prisma.verificationEvent.create({
      data: {
        claimId: claim.id,
        actorEmail: email,
        action: "verify",
        note,
        before: { status: claim.status, staleReason: claim.staleReason } as object,
        after: { status: "fresh", lastVerifiedAt: now.toISOString() } as object,
      },
    });

    return NextResponse.json({ claim: updated, event });
  } catch (err) {
    return handleApiError(err);
  }
}
