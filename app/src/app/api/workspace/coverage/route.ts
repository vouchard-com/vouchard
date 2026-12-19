import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireWorkspace } from "@/lib/scope";

export async function GET() {
  try {
    const { workspaceId } = await requireWorkspace();
    const claims = await prisma.claim.findMany({
      where: { workspaceId, status: { not: "retired" } },
      select: { approvalStatus: true, status: true },
    });

    const total = claims.length;
    const drafts = claims.filter((c) => c.approvalStatus === "draft").length;
    const verified = claims.filter(
      (c) =>
        c.approvalStatus === "approved" &&
        (c.status === "fresh" || c.status === "stale" || c.status === "expired")
    ).length;
    const stale = claims.filter(
      (c) =>
        c.approvalStatus === "approved" && (c.status === "stale" || c.status === "expired")
    ).length;

    const coveragePct = total > 0 ? Math.round((verified / total) * 1000) / 10 : 0;
    return NextResponse.json({ total, verified, drafts, stale, coveragePct });
  } catch (err) {
    return handleApiError(err);
  }
}
