import { NextRequest, NextResponse } from "next/server";
import { ApiError, handleApiError, requireWorkspace } from "@/lib/scope";
import { ingestSchemaYml } from "@/lib/schema-ingest";

export async function POST(req: NextRequest) {
  try {
    const { workspaceId } = await requireWorkspace();
    const form = await req.formData();
    const files: { name: string; content: string }[] = [];

    for (const [, value] of Array.from(form.entries())) {
      if (value && typeof value !== "string") {
        if (value.size > 5 * 1024 * 1024) {
          throw new ApiError(413, "schema.yml is too large (max 5 MB)", "payload_too_large");
        }
        files.push({ name: value.name || "schema.yml", content: await value.text() });
      }
    }

    if (files.length === 0) {
      throw new ApiError(400, "At least one schema.yml file is required", "validation_error");
    }

    const result = await ingestSchemaYml(workspaceId, files);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
