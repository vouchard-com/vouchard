import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireWorkspace } from "@/lib/scope";

export async function GET(req: NextRequest) {
  try {
    const { workspaceId } = await requireWorkspace();
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();

    const artifacts = await prisma.sourceArtifact.findMany({
      where: {
        workspaceId,
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { externalId: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      take: 20,
      orderBy: { name: "asc" },
    });
    return NextResponse.json(artifacts);
  } catch (err) {
    return handleApiError(err);
  }
}
