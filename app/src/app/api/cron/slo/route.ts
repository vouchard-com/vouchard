import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (process.env.CRON_SECRET && auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const claims = await prisma.claim.findMany({
    where: {
      status: { in: ["fresh", "stale"] },
      approvalStatus: "approved",
    },
  });

  const now = Date.now();
  let transitioned = 0;

  for (const c of claims) {
    const anchor = (c.lastVerifiedAt || c.createdAt).getTime();
    const daysSince = Math.floor((now - anchor) / 86400000);

    if (daysSince > c.sloDays * 2) {
      await prisma.claim.update({
        where: { id: c.id },
        data: { status: "retired", staleReason: "auto_retired" },
      });
      await prisma.verificationEvent.create({
        data: { claimId: c.id, actorEmail: "system@vouchard", action: "auto_retired" },
      });
      transitioned++;
    } else if (daysSince > c.sloDays && c.status === "fresh") {
      await prisma.claim.update({
        where: { id: c.id },
        data: { status: "stale", staleReason: "slo_expired" },
      });
      transitioned++;
    }
  }

  return NextResponse.json({ ok: true, evaluated: claims.length, transitioned });
}
