import bcrypt from "bcryptjs";
import { PrismaClient, UserRole } from "@prisma/client";

const prisma = new PrismaClient();

export const DEMO_PHARMACY_ID = "00000000-0000-4000-8000-000000000001";

export const DEMO_USERS = [
  {
    id: "00000000-0000-4000-8000-000000000101",
    name: "Amina Rahman",
    email: "admin@demo.com",
    password: "AdminDemo#2026",
    role: UserRole.ADMIN,
  },
  {
    id: "00000000-0000-4000-8000-000000000102",
    name: "Tariq Hasan",
    email: "manager@demo.com",
    password: "ManagerDemo#2026",
    role: UserRole.MANAGER,
  },
  {
    id: "00000000-0000-4000-8000-000000000103",
    name: "Rafi Ahmed",
    email: "cashier@demo.com",
    password: "CashierDemo#2026",
    role: UserRole.CASHIER,
  },
] as const;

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

  const pharmacy = await prisma.pharmacy.upsert({
    where: { id: DEMO_PHARMACY_ID },
    update: {
      name: "PharmaDesk Demo Pharmacy",
      address: "House 14, Road 6, Dhanmondi, Dhaka",
      phone: "+880-1700-000100",
      vatPercent: "0.00",
      cashierMaxDiscountPercent: "10.00",
      lowStockDefault: 10,
      currency: "BDT",
    },
    create: {
      id: DEMO_PHARMACY_ID,
      name: "PharmaDesk Demo Pharmacy",
      address: "House 14, Road 6, Dhanmondi, Dhaka",
      phone: "+880-1700-000100",
      vatPercent: "0.00",
      cashierMaxDiscountPercent: "10.00",
      lowStockDefault: 10,
      currency: "BDT",
    },
  });

  for (const demoUser of DEMO_USERS) {
    const passwordHash = await bcrypt.hash(demoUser.password, 12);
    await prisma.user.upsert({
      where: { email: demoUser.email },
      update: {
        name: demoUser.name,
        role: demoUser.role,
        passwordHash,
        isActive: true,
        failedLoginCount: 0,
        lockedUntil: null,
      },
      create: {
        id: demoUser.id,
        pharmacyId: pharmacy.id,
        name: demoUser.name,
        email: demoUser.email,
        passwordHash,
        role: demoUser.role,
        isActive: true,
      },
    });
  }

  console.log(
    `Seeded pharmacy "${pharmacy.name}" and ${DEMO_USERS.length} demo users.`,
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
