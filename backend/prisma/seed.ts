import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
  max: 5,
  connectionTimeoutMillis: 5000,
});
const prisma = new PrismaClient({ adapter });

const roles = [
  ["CUSTOMER", "Customer"],
  ["MERCHANT_OWNER", "Merchant owner"],
  ["MERCHANT_STAFF", "Merchant staff"],
  ["DRIVER", "Driver"],
  ["SUPPORT", "Support"],
  ["OPERATIONS_ADMIN", "Operations administrator"],
  ["FINANCE_ADMIN", "Finance administrator"],
];

try {
  for (const [code, name] of roles) {
    await prisma.role.upsert({
      where: { code },
      update: { name },
      create: { code, name },
    });
  }
} catch {
  process.stderr.write("Role seed failed. Check database connectivity and schema migration.\n");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
