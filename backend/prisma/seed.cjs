const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const roles = [
  ["CUSTOMER", "Customer"],
  ["MERCHANT_OWNER", "Merchant owner"],
  ["MERCHANT_STAFF", "Merchant staff"],
  ["DRIVER", "Driver"],
  ["SUPPORT", "Support"],
  ["OPERATIONS_ADMIN", "Operations administrator"],
  ["FINANCE_ADMIN", "Finance administrator"],
];

async function main() {
  for (const [code, name] of roles) {
    await prisma.role.upsert({
      where: { code },
      update: { name },
      create: { code, name },
    });
  }
}

main()
  .catch((error) => {
    process.stderr.write("Role seed failed. Check database connectivity and schema migration.\n");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
