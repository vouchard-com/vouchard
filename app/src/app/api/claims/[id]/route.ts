import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError, handleApiError, requireWorkspace } from "@/lib/scope";
import { syncConflictsForClaim } from "@/lib/conflicts";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { workspaceId } = await requireWorkspace();
    const claim = await prisma.claim.findFirst({
      where: { id: params.id, workspaceId },
      include: {
        dependencies: { where: { active: true }, include: { artifact: true } },
        conflicts: { orderBy: { createdAt: "desc" } },
        drifts: { orderBy: { detectedAt: "desc" }, take: 5 },
        verifications: { orderBy: { createdAt: "desc" }, take: 10 },
      },
    });
    if (!claim) throw new ApiError(404, "Claim not found", "not_found");
    return NextResponse.json(claim);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { workspaceId, email } = await requireWorkspace();
    const existing = await prisma.claim.findFirst({ where: { id: params.id, workspaceId } });
    if (!existing) throw new ApiError(404, "Claim not found", "not_found");

    const body = await req.json();
    const updated = await prisma.claim.update({
      where: { id: existing.id },
      data: {
        ...(body.statement !== undefined ? { statement: String(body.statement).trim() } : {}),
        ...(body.domain !== undefined ? { domain: String(body.domain).trim() } : {}),
        ...(body.ownerEmail !== undefined ? { ownerEmail: String(body.ownerEmail).trim() } : {}),
        ...(body.sloDays !== undefined ? { sloDays: Number(body.sloDays) } : {}),
        ...(body.sourceUrl !== undefined ? { sourceUrl: body.sourceUrl ? String(body.sourceUrl) : null } : {}),
      },
    });

    await prisma.verificationEvent.create({
      data: {
        claimId: existing.id,
        actorEmail: email,
        action: "edit",
        before: { statement: existing.statement, ownerEmail: existing.ownerEmail } as object,
        after: { statement: updated.statement, ownerEmail: updated.ownerEmail } as object,
      },
    });

    await syncConflictsForClaim(workspaceId, existing.id);
    return NextResponse.json(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { workspaceId, email } = await requireWorkspace();
    const existing = await prisma.claim.findFirst({ where: { id: params.id, workspaceId } });
    if (!existing) throw new ApiError(404, "Claim not found", "not_found");

    const retired = await prisma.claim.update({
      where: { id: existing.id },
      data: { status: "retired" },
    });
    await prisma.verificationEvent.create({
      data: { claimId: existing.id, actorEmail: email, action: "retire" },
    });
    return NextResponse.json(retired);
  } catch (err) {
    return handleApiError(err);
  }
}
