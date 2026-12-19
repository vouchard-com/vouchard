import { prisma } from "./db";
import { coreDetectDuplicates, coreFingerprint, coreParseSchemaYml } from "./core-client";

export async function ingestSchemaYml(
  workspaceId: string,
  files: { name: string; content: string }[],
  commitSha?: string
) {
  const ws = await prisma.workspace.findUnique({ where: { id: workspaceId } });
  const existingClaims = await prisma.claim.findMany({
    where: { workspaceId, status: { not: "retired" } },
    select: { id: true, statement: true, sourceLocator: true },
  });

  const existingLocators = new Set(
    existingClaims.map((c) => c.sourceLocator).filter((x): x is string => Boolean(x))
  );

  let draftsCreated = 0;
  let skipped = 0;
  const createdClaims = [];

  for (const file of files) {
    const { drafts } = await coreParseSchemaYml(file.content, file.name, commitSha);
    for (const d of drafts) {
      if (existingLocators.has(d.source_locator)) {
        skipped++;
        continue;
      }
      existingLocators.add(d.source_locator);

      const dupRes = await coreDetectDuplicates(
        d.statement,
        existingClaims.map((c) => ({ id: c.id, statement: c.statement }))
      );
      const fp = await coreFingerprint(d.statement);

      const ownerEmail =
        d.suggested_owner || ws?.defaultOwnerEmail || "";
      const domain = d.suggested_domain || ws?.defaultDomain || "customer";
      const sloDays = d.suggested_slo_days || ws?.defaultSloDays || 30;

      const created = await prisma.claim.create({
        data: {
          workspaceId,
          statement: d.statement,
          normalizedText: dupRes.normalized,
          domain,
          ownerEmail,
          sloDays,
          status: "fresh",
          approvalStatus: "draft",
          sourceKind: "schema_yml",
          sourceLocator: d.source_locator,
          sourceCommitSha: commitSha || null,
          watchedNumbers: fp.numbers as object,
        },
      });

      if (d.artifact_external_id) {
        const modelSuffix = d.artifact_external_id.includes(".")
          ? d.artifact_external_id.split(".").slice(-1)[0]
          : d.artifact_external_id;
        const artifact = await prisma.sourceArtifact.findFirst({
          where: {
            workspaceId,
            OR: [
              { externalId: d.artifact_external_id },
              { externalId: { endsWith: `.${modelSuffix}` } },
            ],
          },
        });
        if (artifact) {
          await prisma.dependency.create({
            data: { claimId: created.id, artifactId: artifact.id },
          });
        }
      }

      draftsCreated++;
      if (createdClaims.length < 50) {
        createdClaims.push(created);
      }
    }
  }

  return { draftsCreated, skipped, claims: createdClaims };
}
