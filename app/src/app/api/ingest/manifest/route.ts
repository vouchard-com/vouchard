import { NextRequest, NextResponse } from "next/server";
import { ApiError, handleApiError, requireWorkspace } from "@/lib/scope";
import { ingestManifest } from "@/lib/ingest";

export async function POST(req: NextRequest) {
  try {
    const { workspaceId } = await requireWorkspace();
    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") {
      throw new ApiError(400, "manifest.json file is required", "validation_error");
    }
    if (file.size > 20 * 1024 * 1024) {
      throw new ApiError(413, "Manifest is too large (max 20 MB)", "payload_too_large");
    }

    let json: unknown;
    try {
      json = JSON.parse(await file.text());
    } catch {
      throw new ApiError(400, "That file isn't valid JSON", "invalid_json");
    }

    if (!json || typeof json !== "object" || !("nodes" in json)) {
      throw new ApiError(400, "That doesn't look like a dbt manifest.json", "invalid_manifest");
    }

    const res = await ingestManifest(workspaceId, json);
    return NextResponse.json(res);
  } catch (err) {
    return handleApiError(err);
  }
}
