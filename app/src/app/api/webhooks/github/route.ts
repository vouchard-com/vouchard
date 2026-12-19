import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { coreParseSchemaYml } from "@/lib/core-client";

function verifySignature(payload: string, secret: string, sigHeader: string | null): boolean {
  if (!sigHeader || !sigHeader.startsWith("sha256=")) return false;
  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(payload).digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sigHeader));
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const event = req.headers.get("x-github-event") || "";
  const deliveryId = req.headers.get("x-github-delivery") || "";
  const sig = req.headers.get("x-hub-signature-256");

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const repoFullName = (payload.repository as { full_name?: string } | undefined)?.full_name;
  if (!repoFullName) {
    return NextResponse.json({ error: "missing_repository" }, { status: 400 });
  }

  const workspace = await prisma.workspace.findFirst({
    where: { githubRepoFullName: repoFullName },
  });
  if (!workspace || !workspace.githubWebhookSecret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  if (!verifySignature(rawBody, workspace.githubWebhookSecret, sig)) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }

  if (deliveryId) {
    const dup = await prisma.changeEvent.findFirst({
      where: { workspaceId: workspace.id, externalId: deliveryId },
    });
    if (dup) {
      return NextResponse.json({ ok: true, duplicate: true });
    }
  }

  await prisma.changeEvent.create({
    data: {
      workspaceId: workspace.id,
      source: event === "pull_request" ? "github_pr" : "github_push",
      externalId: deliveryId || null,
      payload: payload as object,
    },
  });

  // Read-only for pull_request: never flip claims
  if (event === "pull_request") {
    return NextResponse.json({ ok: true, mode: "preview_only" });
  }

  // Push event: check schema.yml changes if provided inline or via commits
  if (event === "push") {
    const ref = String(payload.ref || "");
    if (ref && !ref.endsWith(`/${workspace.githubBranchFilter}`)) {
      return NextResponse.json({ ok: true, skipped: "branch_mismatch" });
    }

    const schemaChanges = Array.isArray(payload.schemaChanges)
      ? (payload.schemaChanges as { path: string; beforeYaml: string; afterYaml: string }[])
      : [];

    let flipped = 0;
    for (const sc of schemaChanges) {
      const prev = await coreParseSchemaYml(sc.beforeYaml, sc.path);
      const next = await coreParseSchemaYml(sc.afterYaml, sc.path);
      const prevMap = new Map(prev.drafts.map((d) => [d.source_locator, d]));

      for (const c of next.drafts) {
        const p = prevMap.get(c.source_locator);
        if (!p || p.statement === c.statement) continue;

        const claim = await prisma.claim.findFirst({
          where: {
            workspaceId: workspace.id,
            sourceLocator: c.source_locator,
            approvalStatus: "approved",
            status: { not: "retired" },
          },
        });
        if (!claim) continue;

        await prisma.claim.update({
          where: { id: claim.id },
          data: {
            status: "stale",
            staleReason: "definition_changed",
            staleDetail: {
              artifact: c.artifact_external_id,
              locator: c.source_locator,
              oldDescription: p.statement,
              newDescription: c.statement,
            } as object,
          },
        });
        await prisma.driftRecord.create({
          data: {
            workspaceId: workspace.id,
            claimId: claim.id,
            artifactId: c.artifact_external_id || "schema_yml",
            changeType: "definition_changed",
            severity: "high",
            detail: { oldDescription: p.statement, newDescription: c.statement } as object,
            autoVerified: false,
          },
        });
        flipped++;
      }
    }

    return NextResponse.json({ ok: true, flipped });
  }

  return NextResponse.json({ ok: true });
}
