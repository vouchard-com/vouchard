const BASE = process.env.VOUCHARD_CORE_URL || "http://localhost:8000";

async function postCore<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const text = await r.text();
    throw new Error(`core error ${r.status}: ${text}`);
  }
  return r.json() as Promise<T>;
}

export async function coreParseManifest(manifest: unknown) {
  return postCore<{
    artifacts: {
      type: string;
      external_id: string;
      name: string;
      raw_code: string;
      columns: string[];
      description?: string | null;
      meta?: Record<string, unknown> | null;
      tags?: string[] | null;
    }[];
    nodeCount: number;
    modelCount: number;
    testCount: number;
    warnings: string[];
  }>("/parse-manifest", { manifest });
}

export async function coreParseSchemaYml(yaml: string, filePath: string, commitSha?: string) {
  return postCore<{
    drafts: {
      statement: string;
      source_kind: string;
      source_locator: string;
      artifact_external_id?: string | null;
      suggested_owner?: string | null;
      suggested_domain?: string | null;
      suggested_slo_days?: number | null;
      commit_sha?: string | null;
    }[];
  }>("/parse-schema-yml", { yaml, filePath, commitSha });
}

export async function coreHashSql(
  sql: string,
  description?: string | null,
  meta?: Record<string, unknown> | null,
  tags?: string[] | null
) {
  return postCore<{
    canonicalHash: string;
    schemaHash: string;
    logicHash: string;
    descriptionHash: string;
    metaHash: string;
    depHash: string;
    numericTokens: { column: string; operator: string; value: number; clause: string }[];
    columns: string[];
    definitionText?: string | null;
    parseFailed: boolean;
  }>("/hash-sql", { sql, dialect: "postgres", description, meta, tags });
}

export async function coreComputeDrift(prev: unknown[], next: unknown[]) {
  return postCore<{
    changed: string[];
    added: string[];
    removed: string[];
    candidates: {
      artifactExternalId: string;
      changeType: string;
      severity: string;
      detail: Record<string, unknown>;
    }[];
    summary: Record<string, number>;
  }>("/compute-drift", { prev, next, dialect: "postgres" });
}

export async function coreFingerprint(statement: string, tokens?: unknown[]) {
  return postCore<{
    numbers: { value: number; unit: string | null; raw: string }[];
    comparison?: { match: boolean; mismatches: { claimValue: number; artifactValue: number | null; column: string | null }[] };
  }>("/fingerprint", { statement, tokens });
}

export async function coreDetectDuplicates(candidate: string, existing: { id: string; statement: string }[]) {
  return postCore<{
    normalized: string;
    matches: { claim_id: string; statement: string; similarity: number; match_type: "exact" | "near" }[];
  }>("/detect-duplicates", { candidate, existing });
}

export async function coreDetectConflicts(claim: unknown, artifacts: unknown[], existing: unknown[] = []) {
  return postCore<{
    conflicts: {
      conflictType: string;
      artifactId?: string | null;
      severity: string;
      evidence: Record<string, unknown>;
      dedupeKey: string;
    }[];
  }>("/detect-conflicts", { claim, artifacts, existing });
}
