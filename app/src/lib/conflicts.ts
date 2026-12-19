import { prisma } from "./db";
import { coreDetectConflicts } from "./core-client";

export async function syncConflictsForClaim(workspaceId: string, claimId: string) {
  const claim = await prisma.claim.findFirst({
    where: { id: claimId, workspaceId },
    include: {
      dependencies: { where: { active: true }, include: { artifact: true } },
    },
  });
  if (!claim || claim.status === "retired") return [];

  const artifacts = claim.dependencies.map((d) => ({
    id: d.artifact.id,
    externalId: d.artifact.externalId,
    name: d.artifact.name,
    numericTokens: d.artifact.numericTokens,
  }));

  if (artifacts.length === 0) return [];

  const { conflicts } = await coreDetectConflicts(
    { id: claim.id, statement: claim.statement },
    artifacts,
    []
  );

  const created = [];
  for (const c of conflicts) {
    const row = await prisma.conflict.upsert({
      where: {
        workspaceId_dedupeKey: { workspaceId, dedupeKey: c.dedupeKey },
      },
      update: {
        evidence: c.evidence as object,
        severity: c.severity,
      },
      create: {
        workspaceId,
        claimId: claim.id,
        artifactId: c.artifactId || null,
        conflictType: c.conflictType,
        severity: c.severity,
        evidence: c.evidence as object,
        dedupeKey: c.dedupeKey,
      },
    });
    created.push(row);
  }
  return created;
}
