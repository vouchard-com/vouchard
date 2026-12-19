import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const email = "demo@vouchard.com";
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    const ws = await prisma.workspace.create({
      data: {
        name: "Sample Workspace",
        isDemo: true,
        defaultOwnerEmail: email,
        defaultDomain: "customer",
      },
    });
    user = await prisma.user.create({
      data: { email, workspaceId: ws.id },
    });
  }
  console.log("Seeded user:", user.email, "workspace:", user.workspaceId);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
