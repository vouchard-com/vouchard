import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError, handleApiError, requireWorkspace } from "@/lib/scope";
import { syncConflictsForClaim } from "@/lib/conflicts";

export async function POST(req: NextRequest) {
  try {
    const { workspaceId, email } = await requireWorkspace();
    const body = await req.json();
    const claimIds: string[] = Array.isArray(body.claimIds) ? body.claimIds : [];
    if (claimIds.length === 0) {
      throw new ApiError(400, "claimIds must be a non-empty array", "validation_error");
    }

    const ws = await prisma.workspace.findUnique({ where: { id: workspaceId } });
    const drafts = await prisma.claim.findMany({
      where: { workspaceId, approvalStatus: "draft", id: { in: claimIds } },
    });

    for (const c of drafts) {
      const owner = body.ownerEmail || c.ownerEmail || ws?.defaultOwnerEmail;
      if (!owner) {
        throw new ApiError(400, "Every claim needs an owner to be approved", "missing_owner");
      }
    }

    const now = new Date();
    for (const c of drafts) {
      const owner = String(body.ownerEmail || c.ownerEmail || ws?.defaultOwnerEmail);
      await prisma.claim.update({
        where: { id: c.id },
        data: {
          approvalStatus: "approved",
          approvedBy: email,
          approvedAt: now,
          ownerEmail: owner,
          status: "fresh",
          lastVerifiedAt: now,
          domain: body.domain ? String(body.domain) : c.domain,
          sloDays: body.sloDays ? Number(body.sloDays) : c.sloDays,
        },
      });
      await prisma.verificationEvent.create({
        data: {
          claimId: c.id,
          actorEmail: email,
          action: "approve",
          before: { approvalStatus: "draft" } as object,
          after: { approvalStatus: "approved", ownerEmail: owner } as object,
        },
      });
      await syncConflictsForClaim(workspaceId, c.id);
    }

    return NextResponse.json({ approved: drafts.length });
  } catch (err) {
    return handleApiError(err);
  }
}
