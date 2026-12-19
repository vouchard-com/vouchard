import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError, handleApiError, requireWorkspace } from "@/lib/scope";
import { coreDetectDuplicates, coreFingerprint } from "@/lib/core-client";

export async function POST(req: NextRequest) {
  try {
    const { workspaceId, email } = await requireWorkspace();
    const contentType = req.headers.get("content-type") || "";
    let csvText = "";
    let commit = false;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      commit = form.get("commit") === "true";
      if (!file || typeof file === "string") {
        throw new ApiError(400, "CSV file is required", "validation_error");
      }
      csvText = await file.text();
    } else {
      const body = await req.json();
      csvText = String(body.csv || "");
      commit = Boolean(body.commit);
    }

    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      throw new ApiError(400, "CSV must include header and at least one row", "validation_error");
    }

    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const idxStmt = headers.indexOf("statement");
    const idxDomain = headers.indexOf("domain");
    const idxOwner = headers.indexOf("owner_email");
    const idxSlo = headers.indexOf("slo_days");

    if (idxStmt === -1) {
      throw new ApiError(400, "CSV must have a 'statement' column", "validation_error");
    }

    const preview: { row: number; statement: string; domain: string; ownerEmail: string; sloDays: number }[] = [];
    const errors: { row: number; message: string }[] = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
      const statement = cols[idxStmt] || "";
      const domain = (idxDomain >= 0 ? cols[idxDomain] : "") || "customer";
      const ownerEmail = (idxOwner >= 0 ? cols[idxOwner] : "") || email;
      const sloDays = idxSlo >= 0 && cols[idxSlo] ? Number(cols[idxSlo]) : 30;

      if (statement.length < 10) {
        errors.push({ row: i + 1, message: "Statement must be at least 10 characters" });
        continue;
      }
      preview.push({ row: i + 1, statement, domain, ownerEmail, sloDays: Number.isFinite(sloDays) ? sloDays : 30 });
    }

    if (commit) {
      const existing = await prisma.claim.findMany({
        where: { workspaceId },
        select: { id: true, statement: true },
      });
      let created = 0;
      for (const item of preview) {
        const dup = await coreDetectDuplicates(item.statement, existing);
        const fp = await coreFingerprint(item.statement);
        await prisma.claim.create({
          data: {
            workspaceId,
            statement: item.statement,
            normalizedText: dup.normalized,
            domain: item.domain,
            ownerEmail: item.ownerEmail,
            sloDays: item.sloDays,
            status: "fresh",
            approvalStatus: "approved",
            approvedBy: email,
            approvedAt: new Date(),
            lastVerifiedAt: new Date(),
            sourceKind: "csv",
            watchedNumbers: fp.numbers as object,
          },
        });
        created++;
      }
      return NextResponse.json({ created, errors });
    }

    return NextResponse.json({ preview, errors });
  } catch (err) {
    return handleApiError(err);
  }
}
