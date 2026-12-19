import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError, handleApiError, requireWorkspace } from "@/lib/scope";
import { syncConflictsForClaim } from "@/lib/conflicts";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { workspaceId } = await requireWorkspace();
    const claim = await prisma.claim.findFirst({ where: { id: params.id, workspaceId } });
    if (!claim) throw new ApiError(404, "Claim not found", "not_found");

    const { artifactId } = await req.json();
    const artifact = await prisma.sourceArtifact.findFirst({
      where: { id: String(artifactId), workspaceId },
    });
    if (!artifact) throw new ApiError(404, "Artifact not found", "not_found");

    const dep = await prisma.dependency.upsert({
      where: { claimId_artifactId: { claimId: claim.id, artifactId: artifact.id } },
      update: { active: true },
      create: { claimId: claim.id, artifactId: artifact.id, active: true },
      include: { artifact: true },
    });

    await syncConflictsForClaim(workspaceId, claim.id);
    return NextResponse.json(dep, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
