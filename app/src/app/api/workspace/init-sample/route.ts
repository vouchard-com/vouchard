import { NextResponse } from "next/server";
import { handleApiError, requireWorkspace } from "@/lib/scope";
import { seedSampleWorkspace } from "@/lib/sample-workspace";

export async function POST() {
  try {
    const { workspaceId, email } = await requireWorkspace();
    const res = await seedSampleWorkspace(workspaceId, email);
    return NextResponse.json(res);
  } catch (err) {
    return handleApiError(err);
  }
}
