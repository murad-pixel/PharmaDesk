import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export function assertSeedAllowed(): void {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.DEMO_MODE !== "true"
  ) {
    throw new Error(
      "Refusing to run demo seed in production when DEMO_MODE is not 'true'.",
    );
  }
}

async function main(): Promise<void> {
  assertSeedAllowed();
  // Full deterministic seed (1 pharmacy, 3 demo users, ~150 medicines, ~400 batches,
  // 3 suppliers, ~100 sales) will be populated across Phases 1-4 as modules land.
  const pharmacyCount = await prisma.pharmacy.count();
  console.log(`Seed skeleton check passed (existing pharmacies: ${pharmacyCount}).`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
