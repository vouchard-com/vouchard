import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError, handleApiError, requireWorkspace } from "@/lib/scope";
import { coreDetectDuplicates, coreFingerprint } from "@/lib/core-client";
import { syncConflictsForClaim } from "@/lib/conflicts";

export async function GET(req: NextRequest) {
  try {
    const { workspaceId } = await requireWorkspace();
    const { searchParams } = new URL(req.url);
    const domain = searchParams.get("domain");
    const status = searchParams.get("status");
    const approval = searchParams.get("approval") || "approved";
    const conflict = searchParams.get("conflict");
    const orphan = searchParams.get("orphan");

    const claims = await prisma.claim.findMany({
      where: {
        workspaceId,
        approvalStatus: approval,
        ...(domain ? { domain } : {}),
        ...(status ? { status } : {}),
        ...(conflict === "true" ? { conflicts: { some: { status: "open" } } } : {}),
        ...(orphan === "true" ? { dependencies: { none: { active: true } } } : {}),
      },
      include: {
        conflicts: { where: { status: "open" } },
        dependencies: {
          where: { active: true },
          include: { artifact: { select: { id: true, externalId: true, name: true, type: true } } },
        },
        drifts: { orderBy: { detectedAt: "desc" }, take: 1 },
      },
      orderBy: [{ updatedAt: "desc" }],
    });

    const statusOrder: Record<string, number> = { stale: 0, expired: 1, fresh: 2, retired: 3 };
    const sevOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

    claims.sort((a, b) => {
      const sa = statusOrder[a.status] ?? 9;
      const sb = statusOrder[b.status] ?? 9;
      if (sa !== sb) return sa - sb;
      const ca = a.conflicts.length > 0 ? 0 : 1;
      const cb = b.conflicts.length > 0 ? 0 : 1;
      if (ca !== cb) return ca - cb;
      const da = sevOrder[a.drifts[0]?.severity || "low"] ?? 9;
      const db = sevOrder[b.drifts[0]?.severity || "low"] ?? 9;
      if (da !== db) return da - db;
      const ta = a.lastVerifiedAt?.getTime() ?? a.createdAt.getTime();
      const tb = b.lastVerifiedAt?.getTime() ?? b.createdAt.getTime();
      return ta - tb;
    });

    return NextResponse.json(claims);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { workspaceId, email } = await requireWorkspace();
    const body = await req.json();

    const statement = String(body.statement || "").trim();
    const domain = String(body.domain || "customer").trim();
    const ownerEmail = String(body.ownerEmail || email).trim();
    const sloDays = Number(body.sloDays || 30);
    const sourceUrl = body.sourceUrl ? String(body.sourceUrl).trim() : null;
    const dependsOnIds: string[] = Array.isArray(body.dependsOn) ? body.dependsOn : [];

    if (statement.length < 10) {
      throw new ApiError(400, "statement must be at least 10 characters", "validation_error", {
        field: "statement",
      });
    }

    const existing = await prisma.claim.findMany({
      where: { workspaceId, status: { not: "retired" } },
      select: { id: true, statement: true },
    });

    const dupRes = await coreDetectDuplicates(statement, existing);
    const exactMatch = dupRes.matches.find((m) => m.match_type === "exact");
    if (exactMatch) {
      throw new ApiError(409, "This claim already exists", "duplicate_claim", {
        existingClaim: exactMatch,
      });
    }

    const fp = await coreFingerprint(statement);

    const claim = await prisma.claim.create({
      data: {
        workspaceId,
        statement,
        normalizedText: dupRes.normalized,
        domain,
        ownerEmail,
        sourceUrl,
        sloDays,
        status: "fresh",
        approvalStatus: "approved",
        approvedBy: email,
        approvedAt: new Date(),
        lastVerifiedAt: new Date(),
        watchedNumbers: fp.numbers as object,
        sourceKind: "manual",
      },
    });

    for (const artifactId of dependsOnIds) {
      const art = await prisma.sourceArtifact.findFirst({ where: { id: artifactId, workspaceId } });
      if (art) {
        await prisma.dependency.create({ data: { claimId: claim.id, artifactId: art.id } });
      }
    }

    await syncConflictsForClaim(workspaceId, claim.id);
    const full = await prisma.claim.findFirst({
      where: { id: claim.id, workspaceId },
      include: { conflicts: { where: { status: "open" } }, dependencies: { include: { artifact: true } } },
    });

    return NextResponse.json(full, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
