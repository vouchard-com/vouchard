import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError, handleApiError, requireWorkspace } from "@/lib/scope";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string; depId: string } }
) {
  try {
    const { workspaceId } = await requireWorkspace();
    const claim = await prisma.claim.findFirst({ where: { id: params.id, workspaceId } });
    if (!claim) throw new ApiError(404, "Claim not found", "not_found");

    const dep = await prisma.dependency.findFirst({
      where: { id: params.depId, claimId: claim.id },
    });
    if (!dep) throw new ApiError(404, "Dependency not found", "not_found");

    const updated = await prisma.dependency.update({
      where: { id: dep.id },
      data: { active: false },
    });
    return NextResponse.json(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
