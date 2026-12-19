import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "./auth";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string = "api_error",
    public extra?: Record<string, unknown>
  ) {
    super(message);
  }
}

export async function requireWorkspace() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.workspaceId) {
    throw new ApiError(401, "Not authenticated", "unauthorized");
  }
  return {
    userId: session.user.id,
    workspaceId: session.user.workspaceId,
    email: session.user.email || "user@vouchard.com",
  };
}

export function handleApiError(err: unknown) {
  if (err instanceof ApiError) {
    return NextResponse.json(
      { error: err.code, message: err.message, ...err.extra },
      { status: err.status }
    );
  }
  console.error("[API Error]", err);
  return NextResponse.json(
    { error: "internal_error", message: "An unexpected error occurred" },
    { status: 500 }
  );
}
