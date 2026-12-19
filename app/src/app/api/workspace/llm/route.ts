import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireWorkspace } from "@/lib/scope";

export async function GET() {
  try {
    const { workspaceId } = await requireWorkspace();
    const ws = await prisma.workspace.findUnique({ where: { id: workspaceId } });
    return NextResponse.json({
      enabled: Boolean(ws?.llmEnabled),
      provider: ws?.llmProvider || null,
      model: ws?.llmModel || null,
      baseUrl: ws?.llmBaseUrl || null,
      keyPresent: Boolean(ws?.llmApiKeyEncrypted),
      githubRepoFullName: ws?.githubRepoFullName || null,
      githubBranchFilter: ws?.githubBranchFilter || "main",
      defaultOwnerEmail: ws?.defaultOwnerEmail || null,
      defaultDomain: ws?.defaultDomain || "customer",
      defaultSloDays: ws?.defaultSloDays || 30,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { workspaceId } = await requireWorkspace();
    const body = await req.json();

    const updated = await prisma.workspace.update({
      where: { id: workspaceId },
      data: {
        ...(body.enabled !== undefined ? { llmEnabled: Boolean(body.enabled) } : {}),
        ...(body.provider !== undefined ? { llmProvider: body.provider || null } : {}),
        ...(body.model !== undefined ? { llmModel: body.model || null } : {}),
        ...(body.baseUrl !== undefined ? { llmBaseUrl: body.baseUrl || null } : {}),
        ...(body.apiKey ? { llmApiKeyEncrypted: String(body.apiKey) } : {}),
        ...(body.githubRepoFullName !== undefined
          ? { githubRepoFullName: body.githubRepoFullName || null }
          : {}),
        ...(body.githubWebhookSecret ? { githubWebhookSecret: String(body.githubWebhookSecret) } : {}),
        ...(body.githubBranchFilter !== undefined
          ? { githubBranchFilter: String(body.githubBranchFilter || "main") }
          : {}),
        ...(body.defaultOwnerEmail !== undefined
          ? { defaultOwnerEmail: body.defaultOwnerEmail || null }
          : {}),
        ...(body.defaultDomain !== undefined ? { defaultDomain: String(body.defaultDomain) } : {}),
        ...(body.defaultSloDays !== undefined ? { defaultSloDays: Number(body.defaultSloDays) } : {}),
      },
    });

    return NextResponse.json({
      enabled: updated.llmEnabled,
      provider: updated.llmProvider,
      model: updated.llmModel,
      keyPresent: Boolean(updated.llmApiKeyEncrypted),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
