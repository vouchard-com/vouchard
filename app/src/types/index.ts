export type ClaimStatus = "fresh" | "stale" | "expired" | "retired";
export type ApprovalStatus = "draft" | "approved" | "rejected";
export type ChangeType =
  | "cosmetic"
  | "dependency"
  | "schema"
  | "logic"
  | "numeric"
  | "definition_changed"
  | "demo";
export type ConflictType = "numeric_mismatch" | "duplicate" | "cross_source";

export interface CoverageResponse {
  total: number;
  verified: number;
  drafts: number;
  stale: number;
  coveragePct: number;
}

export interface ClaimDTO {
  id: string;
  statement: string;
  domain: string;
  ownerEmail: string;
  backupOwnerEmail?: string | null;
  sourceUrl?: string | null;
  sloDays: number;
  status: ClaimStatus;
  staleReason?: string | null;
  staleDetail?: Record<string, unknown> | null;
  lastVerifiedAt?: string | null;
  sourceKind: string;
  sourceLocator?: string | null;
  approvalStatus: ApprovalStatus;
  createdAt: string;
  updatedAt: string;
  conflicts?: ConflictDTO[];
  dependencies?: { id: string; artifact: { id: string; externalId: string; name: string; type: string } }[];
}

export interface ConflictDTO {
  id: string;
  claimId: string;
  artifactId?: string | null;
  conflictType: ConflictType;
  severity: string;
  evidence: Record<string, unknown>;
  status: string;
  resolution?: string | null;
  createdAt: string;
}
