import { prisma } from "./db";

export async function seedSampleWorkspace(workspaceId: string, ownerEmail: string) {
  const existing = await prisma.claim.count({ where: { workspaceId } });
  if (existing > 0) return { seeded: false, count: existing };

  await prisma.workspace.update({
    where: { id: workspaceId },
    data: { isDemo: true, name: "Sample Workspace" },
  });

  const art = await prisma.sourceArtifact.upsert({
    where: {
      workspaceId_type_externalId: {
        workspaceId,
        type: "model",
        externalId: "model.fct_orders",
      },
    },
    update: {},
    create: {
      workspaceId,
      type: "model",
      externalId: "model.fct_orders",
      name: "fct_orders",
      canonicalHash: "demo-canon-1",
      schemaHash: "demo-schema-1",
      logicHash: "demo-logic-1",
      descriptionHash: "demo-desc-1",
      metaHash: "demo-meta-1",
      depHash: "demo-dep-1",
      numericTokens: [{ column: "days_since_order", operator: "<=", value: 60, clause: "where" }],
      columns: ["id", "customer_id", "order_at", "days_since_order"],
      definitionText: "Order facts, filtered to active customers in the last 60 days.",
    },
  });

  const now = new Date();
  const daysAgo = (n: number) => new Date(now.getTime() - n * 86400000);

  const sampleDefs = [
    {
      statement: "Active customer = placed order in last 90 days",
      domain: "customer",
      status: "stale",
      staleReason: "numeric_changed",
      staleDetail: { column: "days_since_order", oldValue: 90, newValue: 60 },
      lastVerifiedAt: daysAgo(12),
      linkDep: true,
    },
    {
      statement: "Order facts exclude cancelled and internal test accounts",
      domain: "customer",
      status: "stale",
      staleReason: "definition_changed",
      staleDetail: {
        oldDescription: "Excludes cancelled orders",
        newDescription: "Excludes cancelled and internal test accounts",
      },
      lastVerifiedAt: daysAgo(15),
      linkDep: true,
    },
    {
      statement: "Churned account = zero active seats for 60 consecutive days",
      domain: "growth",
      status: "stale",
      staleReason: "slo_expired",
      staleDetail: { daysOver: 12 },
      lastVerifiedAt: daysAgo(42),
      linkDep: false,
    },
    {
      statement: "MRR excludes one-time setup fees and refunded invoices",
      domain: "revenue",
      status: "fresh",
      lastVerifiedAt: daysAgo(3),
      linkDep: false,
    },
    {
      statement: "Net revenue retention is calculated on a trailing 12-month cohort",
      domain: "revenue",
      status: "fresh",
      lastVerifiedAt: daysAgo(5),
      linkDep: false,
    },
    {
      statement: "Enterprise tier requires annual contract value >= $25,000",
      domain: "revenue",
      status: "fresh",
      lastVerifiedAt: daysAgo(7),
      linkDep: false,
    },
    {
      statement: "Activated workspace has >= 3 weekly active users in first 14 days",
      domain: "growth",
      status: "fresh",
      lastVerifiedAt: daysAgo(2),
      linkDep: false,
    },
    {
      statement: "First-touch attribution uses UTM source within 30-day window",
      domain: "marketing",
      status: "fresh",
      lastVerifiedAt: daysAgo(9),
      linkDep: false,
    },
    {
      statement: "Support SLA response time is measured in business hours only",
      domain: "support",
      status: "fresh",
      lastVerifiedAt: daysAgo(4),
      linkDep: false,
    },
    {
      statement: "Gross margin deducts cloud hosting and third-party payment fees",
      domain: "finance",
      status: "fresh",
      lastVerifiedAt: daysAgo(6),
      linkDep: false,
    },
    {
      statement: "Daily active user = triggered >= 1 core product event per UTC day",
      domain: "product",
      status: "fresh",
      lastVerifiedAt: daysAgo(1),
      linkDep: false,
    },
    {
      statement: "Trial conversion rate excludes internal employee email domains",
      domain: "growth",
      status: "fresh",
      lastVerifiedAt: daysAgo(8),
      linkDep: false,
    },
  ];

  for (const s of sampleDefs) {
    const claim = await prisma.claim.create({
      data: {
        workspaceId,
        statement: s.statement,
        normalizedText: s.statement.toLowerCase(),
        domain: s.domain,
        ownerEmail,
        sloDays: 30,
        status: s.status,
        staleReason: s.staleReason || null,
        staleDetail: (s.staleDetail as object) || undefined,
        lastVerifiedAt: s.lastVerifiedAt,
        approvalStatus: "approved",
        approvedBy: ownerEmail,
        approvedAt: daysAgo(20),
        sourceKind: "schema_yml",
      },
    });
    if (s.linkDep) {
      await prisma.dependency.create({
        data: { claimId: claim.id, artifactId: art.id },
      });
    }
  }

  return { seeded: true, count: sampleDefs.length };
}
