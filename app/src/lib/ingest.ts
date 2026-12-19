import { prisma } from "./db";
import { coreComputeDrift, coreFingerprint, coreHashSql, coreParseManifest } from "./core-client";
import { syncConflictsForClaim } from "./conflicts";
import { ApiError } from "./scope";

export async function ingestManifest(workspaceId: string, manifestJson: unknown) {
  const parsed = await coreParseManifest(manifestJson);
  if (!parsed.artifacts || parsed.artifacts.length === 0) {
    throw new ApiError(400, "Empty manifest — no models or tests found", "empty_manifest");
  }

  const prevArtifacts = await prisma.sourceArtifact.findMany({ where: { workspaceId } });

  const nextWithHashes = await Promise.all(
    parsed.artifacts.map(async (a) => {
      const hashes = await coreHashSql(a.raw_code, a.description, a.meta, a.tags);
      return { ...a, hashes };
    })
  );

  let drift: {
    candidates: { artifactExternalId: string; changeType: string; severity: string; detail: Record<string, unknown> }[];
    summary: Record<string, number>;
    removed: string[];
  } = { candidates: [], summary: {}, removed: [] };

  if (prevArtifacts.length > 0) {
    drift = await coreComputeDrift(
      prevArtifacts.map((p) => ({
        type: p.type,
        external_id: p.externalId,
        name: p.name,
        raw_code: p.definitionText || "",
        columns: p.columns,
        description: p.definitionText,
      })),
      parsed.artifacts
    );
  }

  for (const a of nextWithHashes) {
    await prisma.sourceArtifact.upsert({
      where: {
        workspaceId_type_externalId: {
          workspaceId,
          type: a.type,
          externalId: a.external_id,
        },
      },
      update: {
        name: a.name,
        canonicalHash: a.hashes.canonicalHash,
        schemaHash: a.hashes.schemaHash,
        logicHash: a.hashes.logicHash,
        descriptionHash: a.hashes.descriptionHash,
        metaHash: a.hashes.metaHash,
        depHash: a.hashes.depHash,
        numericTokens: a.hashes.numericTokens as object,
        columns: a.hashes.columns as object,
        definitionText: a.description || null,
        lastSeenAt: new Date(),
      },
      create: {
        workspaceId,
        type: a.type,
        externalId: a.external_id,
        name: a.name,
        canonicalHash: a.hashes.canonicalHash,
        schemaHash: a.hashes.schemaHash,
        logicHash: a.hashes.logicHash,
        descriptionHash: a.hashes.descriptionHash,
        metaHash: a.hashes.metaHash,
        depHash: a.hashes.depHash,
        numericTokens: a.hashes.numericTokens as object,
        columns: a.hashes.columns as object,
        definitionText: a.description || null,
      },
    });
  }

  for (const c of drift.candidates) {
    const art = await prisma.sourceArtifact.findFirst({
      where: { workspaceId, externalId: c.artifactExternalId },
    });
    if (!art) continue;

    const deps = await prisma.dependency.findMany({
      where: { active: true, artifactId: art.id },
      include: { claim: true },
    });

    for (const d of deps) {
      if (d.claim.status === "retired" || d.claim.approvalStatus !== "approved") continue;

      if (c.changeType === "cosmetic") {
        await prisma.driftRecord.create({
          data: {
            workspaceId,
            claimId: d.claimId,
            artifactId: art.id,
            changeType: "cosmetic",
            severity: "low",
            detail: c.detail as object,
            autoVerified: true,
          },
        });
        await prisma.verificationEvent.create({
          data: {
            claimId: d.claimId,
            actorEmail: "system@vouchard",
            action: "auto_verified_cosmetic",
          },
        });
      } else if (c.changeType === "numeric") {
        const fp = await coreFingerprint(d.claim.statement, art.numericTokens as unknown[]);
        if (fp.comparison?.match) {
          await prisma.driftRecord.create({
            data: {
              workspaceId,
              claimId: d.claimId,
              artifactId: art.id,
              changeType: "numeric",
              severity: "low",
              detail: { ...c.detail, fingerprintMatch: true } as object,
              autoVerified: true,
            },
          });
          await prisma.verificationEvent.create({
            data: {
              claimId: d.claimId,
              actorEmail: "system@vouchard",
              action: "auto_verified_fingerprint",
            },
          });
          continue;
        }
        await prisma.claim.update({
          where: { id: d.claimId },
          data: {
            status: "stale",
            staleReason: "numeric_changed",
            staleDetail: c.detail as object,
          },
        });
        await prisma.driftRecord.create({
          data: {
            workspaceId,
            claimId: d.claimId,
            artifactId: art.id,
            changeType: "numeric",
            severity: c.severity,
            detail: c.detail as object,
            autoVerified: false,
          },
        });
        await syncConflictsForClaim(workspaceId, d.claimId);
      } else {
        const staleReason =
          c.changeType === "definition_changed" ? "definition_changed" : `${c.changeType}_changed`;
        await prisma.claim.update({
          where: { id: d.claimId },
          data: {
            status: "stale",
            staleReason,
            staleDetail: c.detail as object,
          },
        });
        await prisma.driftRecord.create({
          data: {
            workspaceId,
            claimId: d.claimId,
            artifactId: art.id,
            changeType: c.changeType,
            severity: c.severity,
            detail: c.detail as object,
            autoVerified: false,
          },
        });
      }
    }
  }

  const changeCount = drift.candidates.length;
  await prisma.manifestUpload.create({
    data: {
      workspaceId,
      nodeCount: parsed.nodeCount,
      changeCount,
      summary: drift.summary as object,
    },
  });

  return {
    nodeCount: parsed.nodeCount,
    modelCount: parsed.modelCount,
    testCount: parsed.testCount,
    changeCount,
    summary: drift.summary,
  };
}
