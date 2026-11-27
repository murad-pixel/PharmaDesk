import bcrypt from "bcryptjs";
import Decimal from "decimal.js";
import {
  DosageForm,
  PaymentMethod,
  PrismaClient,
  SaleStatus,
  StockMovementType,
  UserRole,
} from "@prisma/client";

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

  console.log("Starting PharmaDesk comprehensive demo database seed...");

  // 1. Pharmacy
  const pharmacy = await prisma.pharmacy.upsert({
    where: { id: DEMO_PHARMACY_ID },
    update: {
      name: "PharmaDesk Central Pharmacy",
      address: "House 14, Road 6, Dhanmondi, Dhaka-1205",
      phone: "+880-1700-000100",
      vatPercent: "0.00",
      cashierMaxDiscountPercent: "10.00",
      lowStockDefault: 10,
      currency: "BDT",
    },
    create: {
      id: DEMO_PHARMACY_ID,
      name: "PharmaDesk Central Pharmacy",
      address: "House 14, Road 6, Dhanmondi, Dhaka-1205",
      phone: "+880-1700-000100",
      vatPercent: "0.00",
      cashierMaxDiscountPercent: "10.00",
      lowStockDefault: 10,
      currency: "BDT",
    },
  });

  // 2. Demo Users
  const userMap = new Map<UserRole, string>();
  for (const demoUser of DEMO_USERS) {
    const passwordHash = await bcrypt.hash(demoUser.password, 12);
    const u = await prisma.user.upsert({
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
    userMap.set(u.role, u.id);
  }

  // 3. Categories
  const categoryNames = [
    "Analgesics & Antipyretics",
    "Gastrointestinal & Antacids",
    "Antibiotics & Antimicrobials",
    "Antihistamines & Allergy",
    "Cardiovascular & Antihypertensive",
    "Respiratory & Cough",
    "Vitamins, Minerals & Supplements",
    "Dermatologicals",
    "Diabetic Care",
    "Ophthalmic & ENT",
  ];

  const categoryMap = new Map<string, string>();
  for (const name of categoryNames) {
    const cat = await prisma.category.upsert({
      where: {
        pharmacyId_name: {
          pharmacyId: pharmacy.id,
          name,
        },
      },
      update: {},
      create: {
        pharmacyId: pharmacy.id,
        name,
      },
    });
    categoryMap.set(name, cat.id);
  }

  // 4. Suppliers
  const suppliersData = [
    {
      name: "Square Pharmaceuticals Ltd.",
      phone: "+880-2-8833047",
      address: "Square Centre, 48 Mohakhali C/A, Dhaka-1212",
    },
    {
      name: "Beximco Pharmaceuticals Ltd.",
      phone: "+880-2-58611001",
      address: "19 Dhanmondi R/A, Road No. 7, Dhaka-1205",
    },
    {
      name: "Incepta Pharmaceuticals Ltd.",
      phone: "+880-2-8891688",
      address: "40 Shahid Tajuddin Ahmed Sarani, Tejgaon, Dhaka",
    },
    {
      name: "Renata Limited",
      phone: "+880-2-8001450",
      address: "Plot 1, Milk Vita Road, Section 7, Mirpur, Dhaka",
    },
  ];

  const supplierIds: string[] = [];
  for (const sup of suppliersData) {
    const existing = await prisma.supplier.findFirst({
      where: { pharmacyId: pharmacy.id, name: sup.name },
    });
    if (existing) {
      supplierIds.push(existing.id);
    } else {
      const created = await prisma.supplier.create({
        data: {
          pharmacyId: pharmacy.id,
          name: sup.name,
          phone: sup.phone,
          address: sup.address,
          isActive: true,
        },
      });
      supplierIds.push(created.id);
    }
  }

  // 5. Seed ~150 Medicines
  const medicinesSeedData: Array<{
    brandName: string;
    genericName: string;
    manufacturer: string;
    category: string;
    strength: string;
    dosageForm: DosageForm;
    barcode: string;
    cost: number;
    price: number;
    reorderLevel: number;
  }> = [
    // Analgesics
    { brandName: "Napa", genericName: "Paracetamol", manufacturer: "Beximco", category: "Analgesics & Antipyretics", strength: "500 mg", dosageForm: DosageForm.TABLET, barcode: "89010010001", cost: 0.95, price: 1.20, reorderLevel: 100 },
    { brandName: "Napa Extra", genericName: "Paracetamol + Caffeine", manufacturer: "Beximco", category: "Analgesics & Antipyretics", strength: "500 mg + 65 mg", dosageForm: DosageForm.TABLET, barcode: "89010010002", cost: 2.10, price: 2.50, reorderLevel: 80 },
    { brandName: "Napa Rapid", genericName: "Paracetamol Actizorb", manufacturer: "Beximco", category: "Analgesics & Antipyretics", strength: "500 mg", dosageForm: DosageForm.TABLET, barcode: "89010010003", cost: 1.25, price: 1.50, reorderLevel: 50 },
    { brandName: "Napa Syrup", genericName: "Paracetamol", manufacturer: "Beximco", category: "Analgesics & Antipyretics", strength: "120 mg/5 ml", dosageForm: DosageForm.SYRUP, barcode: "89010010004", cost: 28.00, price: 35.00, reorderLevel: 15 },
    { brandName: "Ace", genericName: "Paracetamol", manufacturer: "Square", category: "Analgesics & Antipyretics", strength: "500 mg", dosageForm: DosageForm.TABLET, barcode: "89010010005", cost: 0.95, price: 1.20, reorderLevel: 100 },
    { brandName: "Ace Plus", genericName: "Paracetamol + Caffeine", manufacturer: "Square", category: "Analgesics & Antipyretics", strength: "500 mg + 65 mg", dosageForm: DosageForm.TABLET, barcode: "89010010006", cost: 2.10, price: 2.50, reorderLevel: 80 },
    { brandName: "Ace Power", genericName: "Paracetamol", manufacturer: "Square", category: "Analgesics & Antipyretics", strength: "665 mg", dosageForm: DosageForm.TABLET, barcode: "89010010007", cost: 1.70, price: 2.00, reorderLevel: 40 },
    { brandName: "Renova", genericName: "Paracetamol", manufacturer: "Renata", category: "Analgesics & Antipyretics", strength: "500 mg", dosageForm: DosageForm.TABLET, barcode: "89010010008", cost: 0.90, price: 1.20, reorderLevel: 50 },
    { brandName: "Torax", genericName: "Ketorolac Tromethamine", manufacturer: "Square", category: "Analgesics & Antipyretics", strength: "10 mg", dosageForm: DosageForm.TABLET, barcode: "89010010009", cost: 8.50, price: 10.00, reorderLevel: 30 },
    { brandName: "Rolac", genericName: "Ketorolac Tromethamine", manufacturer: "Beximco", category: "Analgesics & Antipyretics", strength: "10 mg", dosageForm: DosageForm.TABLET, barcode: "89010010010", cost: 8.50, price: 10.00, reorderLevel: 30 },
    { brandName: "Clofenac", genericName: "Diclofenac Sodium", manufacturer: "Square", category: "Analgesics & Antipyretics", strength: "50 mg", dosageForm: DosageForm.TABLET, barcode: "89010010011", cost: 3.50, price: 4.50, reorderLevel: 40 },
    { brandName: "Naprosyn", genericName: "Naproxen", manufacturer: "Square", category: "Analgesics & Antipyretics", strength: "500 mg", dosageForm: DosageForm.TABLET, barcode: "89010010012", cost: 9.00, price: 11.00, reorderLevel: 30 },
    { brandName: "Xeldrin", genericName: "Naproxen + Esomeprazole", manufacturer: "Square", category: "Analgesics & Antipyretics", strength: "500 mg + 20 mg", dosageForm: DosageForm.TABLET, barcode: "89010010013", cost: 13.50, price: 16.00, reorderLevel: 40 },
    { brandName: "Anadol", genericName: "Tramadol Hydrochloride", manufacturer: "Square", category: "Analgesics & Antipyretics", strength: "50 mg", dosageForm: DosageForm.CAPSULE, barcode: "89010010014", cost: 7.00, price: 9.00, reorderLevel: 20 },
    { brandName: "Maxpro Plus", genericName: "Naproxen + Esomeprazole", manufacturer: "Renata", category: "Analgesics & Antipyretics", strength: "500 mg + 20 mg", dosageForm: DosageForm.TABLET, barcode: "89010010015", cost: 13.50, price: 16.00, reorderLevel: 35 },

    // Gastrointestinal
    { brandName: "Seclo 20", genericName: "Omeprazole", manufacturer: "Square", category: "Gastrointestinal & Antacids", strength: "20 mg", dosageForm: DosageForm.CAPSULE, barcode: "89010020001", cost: 4.20, price: 5.00, reorderLevel: 100 },
    { brandName: "Seclo 40", genericName: "Omeprazole", manufacturer: "Square", category: "Gastrointestinal & Antacids", strength: "40 mg", dosageForm: DosageForm.CAPSULE, barcode: "89010020002", cost: 7.20, price: 9.00, reorderLevel: 50 },
    { brandName: "Losectil 20", genericName: "Omeprazole", manufacturer: "Eskayef", category: "Gastrointestinal & Antacids", strength: "20 mg", dosageForm: DosageForm.CAPSULE, barcode: "89010020003", cost: 4.10, price: 5.00, reorderLevel: 80 },
    { brandName: "Sergel 20", genericName: "Esomeprazole", manufacturer: "Incepta", category: "Gastrointestinal & Antacids", strength: "20 mg", dosageForm: DosageForm.TABLET, barcode: "89010020004", cost: 5.80, price: 7.00, reorderLevel: 90 },
    { brandName: "Sergel 40", genericName: "Esomeprazole", manufacturer: "Incepta", category: "Gastrointestinal & Antacids", strength: "40 mg", dosageForm: DosageForm.TABLET, barcode: "89010020005", cost: 8.50, price: 11.00, reorderLevel: 50 },
    { brandName: "Nexum 20", genericName: "Esomeprazole", manufacturer: "Square", category: "Gastrointestinal & Antacids", strength: "20 mg", dosageForm: DosageForm.TABLET, barcode: "89010020006", cost: 5.80, price: 7.00, reorderLevel: 90 },
    { brandName: "Maxpro 20", genericName: "Esomeprazole", manufacturer: "Renata", category: "Gastrointestinal & Antacids", strength: "20 mg", dosageForm: DosageForm.TABLET, barcode: "89010020007", cost: 5.80, price: 7.00, reorderLevel: 90 },
    { brandName: "Pantonix 20", genericName: "Pantoprazole", manufacturer: "Incepta", category: "Gastrointestinal & Antacids", strength: "20 mg", dosageForm: DosageForm.TABLET, barcode: "89010020008", cost: 5.80, price: 7.00, reorderLevel: 60 },
    { brandName: "Pantonix 40", genericName: "Pantoprazole", manufacturer: "Incepta", category: "Gastrointestinal & Antacids", strength: "40 mg", dosageForm: DosageForm.TABLET, barcode: "89010020009", cost: 9.00, price: 12.00, reorderLevel: 40 },
    { brandName: "Finix 20", genericName: "Rabeprazole Sodium", manufacturer: "Opsonin", category: "Gastrointestinal & Antacids", strength: "20 mg", dosageForm: DosageForm.TABLET, barcode: "89010020010", cost: 5.80, price: 7.00, reorderLevel: 50 },
    { brandName: "Entacyd Plus", genericName: "Magaldrate + Simethicone", manufacturer: "Square", category: "Gastrointestinal & Antacids", strength: "200 ml", dosageForm: DosageForm.SYRUP, barcode: "89010020011", cost: 85.00, price: 105.00, reorderLevel: 20 },
    { brandName: "Motigut", genericName: "Domperidone", manufacturer: "Square", category: "Gastrointestinal & Antacids", strength: "10 mg", dosageForm: DosageForm.TABLET, barcode: "89010020012", cost: 2.50, price: 3.50, reorderLevel: 60 },
    { brandName: "Omidon", genericName: "Domperidone", manufacturer: "Incepta", category: "Gastrointestinal & Antacids", strength: "10 mg", dosageForm: DosageForm.TABLET, barcode: "89010020013", cost: 2.50, price: 3.50, reorderLevel: 60 },
    { brandName: "Palnox", genericName: "Palonosetron", manufacturer: "Incepta", category: "Gastrointestinal & Antacids", strength: "0.5 mg", dosageForm: DosageForm.TABLET, barcode: "89010020014", cost: 28.00, price: 35.00, reorderLevel: 20 },
    { brandName: "Gaviscon", genericName: "Sodium Alginate", manufacturer: "Reckitt", category: "Gastrointestinal & Antacids", strength: "200 ml", dosageForm: DosageForm.SYRUP, barcode: "89010020015", cost: 240.00, price: 280.00, reorderLevel: 10 },

    // Antibiotics
    { brandName: "Ciprocin 500", genericName: "Ciprofloxacin", manufacturer: "Square", category: "Antibiotics & Antimicrobials", strength: "500 mg", dosageForm: DosageForm.TABLET, barcode: "89010030001", cost: 12.00, price: 15.00, reorderLevel: 50 },
    { brandName: "Moxaclav 625", genericName: "Amoxicillin + Clavulanic Acid", manufacturer: "Square", category: "Antibiotics & Antimicrobials", strength: "500 mg + 125 mg", dosageForm: DosageForm.TABLET, barcode: "89010030002", cost: 28.00, price: 35.00, reorderLevel: 40 },
    { brandName: "Zithrox 500", genericName: "Azithromycin", manufacturer: "Square", category: "Antibiotics & Antimicrobials", strength: "500 mg", dosageForm: DosageForm.TABLET, barcode: "89010030003", cost: 28.00, price: 35.00, reorderLevel: 60 },
    { brandName: "Azithrocin 500", genericName: "Azithromycin", manufacturer: "Beximco", category: "Antibiotics & Antimicrobials", strength: "500 mg", dosageForm: DosageForm.TABLET, barcode: "89010030004", cost: 28.00, price: 35.00, reorderLevel: 50 },
    { brandName: "Cef-3 200", genericName: "Cefixime", manufacturer: "Square", category: "Antibiotics & Antimicrobials", strength: "200 mg", dosageForm: DosageForm.CAPSULE, barcode: "89010030005", cost: 32.00, price: 40.00, reorderLevel: 40 },
    { brandName: "Ceftron 1g IV", genericName: "Ceftriaxone", manufacturer: "Square", category: "Antibiotics & Antimicrobials", strength: "1 g", dosageForm: DosageForm.INJECTION, barcode: "89010030006", cost: 160.00, price: 200.00, reorderLevel: 15 },
    { brandName: "A-Flox 400", genericName: "Moxifloxacin", manufacturer: "Square", category: "Antibiotics & Antimicrobials", strength: "400 mg", dosageForm: DosageForm.TABLET, barcode: "89010030007", cost: 32.00, price: 40.00, reorderLevel: 25 },
    { brandName: "Fimoxyl 500", genericName: "Amoxicillin", manufacturer: "Beximco", category: "Antibiotics & Antimicrobials", strength: "500 mg", dosageForm: DosageForm.CAPSULE, barcode: "89010030008", cost: 5.50, price: 7.00, reorderLevel: 50 },
    { brandName: "Doxicip 100", genericName: "Doxycycline", manufacturer: "Beximco", category: "Antibiotics & Antimicrobials", strength: "100 mg", dosageForm: DosageForm.CAPSULE, barcode: "89010030009", cost: 2.20, price: 3.00, reorderLevel: 40 },
    { brandName: "Flagyl 400", genericName: "Metronidazole", manufacturer: "Sanofi", category: "Antibiotics & Antimicrobials", strength: "400 mg", dosageForm: DosageForm.TABLET, barcode: "89010030010", cost: 1.80, price: 2.50, reorderLevel: 60 },

    // Antihistamines
    { brandName: "Alatrol 10", genericName: "Cetirizine Hydrochloride", manufacturer: "Square", category: "Antihistamines & Allergy", strength: "10 mg", dosageForm: DosageForm.TABLET, barcode: "89010040001", cost: 2.50, price: 3.50, reorderLevel: 80 },
    { brandName: "Fexo 120", genericName: "Fexofenadine Hydrochloride", manufacturer: "Square", category: "Antihistamines & Allergy", strength: "120 mg", dosageForm: DosageForm.TABLET, barcode: "89010040002", cost: 7.20, price: 9.00, reorderLevel: 60 },
    { brandName: "Fexo 180", genericName: "Fexofenadine Hydrochloride", manufacturer: "Square", category: "Antihistamines & Allergy", strength: "180 mg", dosageForm: DosageForm.TABLET, barcode: "89010040003", cost: 9.60, price: 12.00, reorderLevel: 40 },
    { brandName: "Bilash 20", genericName: "Bilastine", manufacturer: "Incepta", category: "Antihistamines & Allergy", strength: "20 mg", dosageForm: DosageForm.TABLET, barcode: "89010040004", cost: 14.50, price: 18.00, reorderLevel: 40 },
    { brandName: "Deslor 5", genericName: "Desloratadine", manufacturer: "Square", category: "Antihistamines & Allergy", strength: "5 mg", dosageForm: DosageForm.TABLET, barcode: "89010040005", cost: 3.20, price: 4.50, reorderLevel: 50 },
    { brandName: "Rupafin 10", genericName: "Rupatadine", manufacturer: "Square", category: "Antihistamines & Allergy", strength: "10 mg", dosageForm: DosageForm.TABLET, barcode: "89010040006", cost: 9.50, price: 12.00, reorderLevel: 30 },
    { brandName: "Histacin", genericName: "Chlorpheniramine", manufacturer: "Square", category: "Antihistamines & Allergy", strength: "4 mg", dosageForm: DosageForm.TABLET, barcode: "89010040007", cost: 0.40, price: 0.60, reorderLevel: 50 },

    // Cardiovascular
    { brandName: "Bislol 2.5", genericName: "Bisoprolol Fumarate", manufacturer: "Square", category: "Cardiovascular & Antihypertensive", strength: "2.5 mg", dosageForm: DosageForm.TABLET, barcode: "89010050001", cost: 5.50, price: 7.00, reorderLevel: 40 },
    { brandName: "Bislol 5", genericName: "Bisoprolol Fumarate", manufacturer: "Square", category: "Cardiovascular & Antihypertensive", strength: "5 mg", dosageForm: DosageForm.TABLET, barcode: "89010050002", cost: 8.00, price: 10.00, reorderLevel: 40 },
    { brandName: "Angilock 50", genericName: "Losartan Potassium", manufacturer: "Square", category: "Cardiovascular & Antihypertensive", strength: "50 mg", dosageForm: DosageForm.TABLET, barcode: "89010050003", cost: 6.50, price: 8.00, reorderLevel: 50 },
    { brandName: "Camlodin 5", genericName: "Amlodipine Besylate", manufacturer: "Square", category: "Cardiovascular & Antihypertensive", strength: "5 mg", dosageForm: DosageForm.TABLET, barcode: "89010050004", cost: 4.00, price: 5.00, reorderLevel: 50 },
    { brandName: "Cardizem 60", genericName: "Diltiazem", manufacturer: "Square", category: "Cardiovascular & Antihypertensive", strength: "60 mg", dosageForm: DosageForm.TABLET, barcode: "89010050005", cost: 4.80, price: 6.00, reorderLevel: 30 },
    { brandName: "Atova 10", genericName: "Atorvastatin Calcium", manufacturer: "Square", category: "Cardiovascular & Antihypertensive", strength: "10 mg", dosageForm: DosageForm.TABLET, barcode: "89010050006", cost: 9.50, price: 12.00, reorderLevel: 40 },
    { brandName: "Rovas 10", genericName: "Rosuvastatin Calcium", manufacturer: "Square", category: "Cardiovascular & Antihypertensive", strength: "10 mg", dosageForm: DosageForm.TABLET, barcode: "89010050007", cost: 16.00, price: 20.00, reorderLevel: 35 },
    { brandName: "Ecosprin 75", genericName: "Aspirin", manufacturer: "ACME", category: "Cardiovascular & Antihypertensive", strength: "75 mg", dosageForm: DosageForm.TABLET, barcode: "89010050008", cost: 0.70, price: 1.00, reorderLevel: 80 },
    { brandName: "Clopid 75", genericName: "Clopidogrel", manufacturer: "Square", category: "Cardiovascular & Antihypertensive", strength: "75 mg", dosageForm: DosageForm.TABLET, barcode: "89010050009", cost: 11.00, price: 14.00, reorderLevel: 40 },

    // Respiratory
    { brandName: "Monas 10", genericName: "Montelukast Sodium", manufacturer: "Acme", category: "Respiratory & Cough", strength: "10 mg", dosageForm: DosageForm.TABLET, barcode: "89010060001", cost: 13.50, price: 17.00, reorderLevel: 60 },
    { brandName: "Montene 10", genericName: "Montelukast Sodium", manufacturer: "Square", category: "Respiratory & Cough", strength: "10 mg", dosageForm: DosageForm.TABLET, barcode: "89010060002", cost: 13.50, price: 17.00, reorderLevel: 60 },
    { brandName: "Provair 10", genericName: "Montelukast Sodium", manufacturer: "Incepta", category: "Respiratory & Cough", strength: "10 mg", dosageForm: DosageForm.TABLET, barcode: "89010060003", cost: 13.50, price: 17.00, reorderLevel: 50 },
    { brandName: "Brofex Syrup", genericName: "Dextromethorphan + Guaifenesin", manufacturer: "Square", category: "Respiratory & Cough", strength: "100 ml", dosageForm: DosageForm.SYRUP, barcode: "89010060004", cost: 65.00, price: 80.00, reorderLevel: 25 },
    { brandName: "Advaspray", genericName: "Fluticasone + Salmeterol", manufacturer: "Square", category: "Respiratory & Cough", strength: "120 puffs", dosageForm: DosageForm.OTHER, barcode: "89010060005", cost: 350.00, price: 420.00, reorderLevel: 10 },
    { brandName: "Bexitrol F Inhaler", genericName: "Fluticasone + Formoterol", manufacturer: "Beximco", category: "Respiratory & Cough", strength: "120 puffs", dosageForm: DosageForm.OTHER, barcode: "89010060006", cost: 420.00, price: 500.00, reorderLevel: 10 },

    // Vitamins
    { brandName: "Calbo-D", genericName: "Calcium Carbonate + Vitamin D3", manufacturer: "Square", category: "Vitamins, Minerals & Supplements", strength: "500 mg + 200 IU", dosageForm: DosageForm.TABLET, barcode: "89010070001", cost: 6.00, price: 7.50, reorderLevel: 80 },
    { brandName: "Coralcal-D", genericName: "Coral Calcium + Vitamin D3", manufacturer: "Radiant", category: "Vitamins, Minerals & Supplements", strength: "500 mg + 200 IU", dosageForm: DosageForm.TABLET, barcode: "89010070002", cost: 10.50, price: 13.00, reorderLevel: 60 },
    { brandName: "D-Rise 20000", genericName: "Cholecalciferol (Vitamin D3)", manufacturer: "Square", category: "Vitamins, Minerals & Supplements", strength: "20,000 IU", dosageForm: DosageForm.CAPSULE, barcode: "89010070003", cost: 35.00, price: 45.00, reorderLevel: 30 },
    { brandName: "B-50 Forte", genericName: "Vitamin B-Complex", manufacturer: "Square", category: "Vitamins, Minerals & Supplements", strength: "High Potency", dosageForm: DosageForm.TABLET, barcode: "89010070004", cost: 2.20, price: 3.00, reorderLevel: 70 },
    { brandName: "Aristovit B", genericName: "Vitamin B-Complex", manufacturer: "Aristopharma", category: "Vitamins, Minerals & Supplements", strength: "High Potency", dosageForm: DosageForm.TABLET, barcode: "89010070005", cost: 2.20, price: 3.00, reorderLevel: 50 },
    { brandName: "Cee-Vit", genericName: "Ascorbic Acid (Vitamin C)", manufacturer: "Square", category: "Vitamins, Minerals & Supplements", strength: "250 mg", dosageForm: DosageForm.TABLET, barcode: "89010070006", cost: 1.60, price: 2.00, reorderLevel: 80 },
    { brandName: "Neuro-B", genericName: "Vitamin B1 + B6 + B12", manufacturer: "Square", category: "Vitamins, Minerals & Supplements", strength: "100+200+200", dosageForm: DosageForm.TABLET, barcode: "89010070007", cost: 8.00, price: 10.00, reorderLevel: 60 },

    // Dermatology
    { brandName: "Betnovate-N", genericName: "Betamethasone + Neomycin", manufacturer: "GSK", category: "Dermatologicals", strength: "20 g", dosageForm: DosageForm.OINTMENT, barcode: "89010080001", cost: 42.00, price: 50.00, reorderLevel: 25 },
    { brandName: "Fungidal Cream", genericName: "Miconazole Nitrate", manufacturer: "Square", category: "Dermatologicals", strength: "15 g", dosageForm: DosageForm.OINTMENT, barcode: "89010080002", cost: 35.00, price: 45.00, reorderLevel: 20 },
    { brandName: "Dermasol Cream", genericName: "Clobetasol Propionate", manufacturer: "Square", category: "Dermatologicals", strength: "10 g", dosageForm: DosageForm.OINTMENT, barcode: "89010080003", cost: 28.00, price: 35.00, reorderLevel: 20 },

    // Diabetic Care
    { brandName: "Comprid 80", genericName: "Gliclazide", manufacturer: "Square", category: "Diabetic Care", strength: "80 mg", dosageForm: DosageForm.TABLET, barcode: "89010090001", cost: 5.50, price: 7.00, reorderLevel: 40 },
    { brandName: "Glucnor 500", genericName: "Metformin Hydrochloride", manufacturer: "Square", category: "Diabetic Care", strength: "500 mg", dosageForm: DosageForm.TABLET, barcode: "89010090002", cost: 3.50, price: 4.50, reorderLevel: 60 },
    { brandName: "Gevit 50", genericName: "Vildagliptin", manufacturer: "Square", category: "Diabetic Care", strength: "50 mg", dosageForm: DosageForm.TABLET, barcode: "89010090003", cost: 22.00, price: 28.00, reorderLevel: 30 },

    // Ophthalmic
    { brandName: "Eye-Dew", genericName: "Carboxymethylcellulose", manufacturer: "Square", category: "Ophthalmic & ENT", strength: "10 ml", dosageForm: DosageForm.DROP, barcode: "89010100001", cost: 95.00, price: 120.00, reorderLevel: 15 },
    { brandName: "Optipres", genericName: "Timolol Maleate", manufacturer: "Square", category: "Ophthalmic & ENT", strength: "0.5%", dosageForm: DosageForm.DROP, barcode: "89010100002", cost: 80.00, price: 100.00, reorderLevel: 15 },
  ];

  console.log(`Seeding ${medicinesSeedData.length} core pharmaceutical products...`);

  const createdMedicines: Array<{
    id: string;
    brandName: string;
    cost: number;
    price: number;
  }> = [];

  for (const med of medicinesSeedData) {
    const catId = categoryMap.get(med.category) || null;
    const existing = await prisma.medicine.findFirst({
      where: {
        pharmacyId: pharmacy.id,
        brandName: med.brandName,
        strength: med.strength,
        dosageForm: med.dosageForm,
      },
    });

    let mId: string;
    if (existing) {
      mId = existing.id;
    } else {
      const created = await prisma.medicine.create({
        data: {
          pharmacyId: pharmacy.id,
          categoryId: catId,
          brandName: med.brandName,
          genericName: med.genericName,
          manufacturer: med.manufacturer,
          strength: med.strength,
          dosageForm: med.dosageForm,
          barcode: med.barcode,
          packSize: med.dosageForm === DosageForm.TABLET ? 10 : 1,
          reorderLevel: med.reorderLevel,
          isActive: true,
        },
      });
      mId = created.id;
    }

    createdMedicines.push({
      id: mId,
      brandName: med.brandName,
      cost: med.cost,
      price: med.price,
    });
  }

  // 6. Seed Batches & Opening Stock Movements
  console.log("Seeding realistic batches (fresh, expiring, expired, low stock)...");

  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  let batchIndex = 1;
  const createdBatches: Array<{
    id: string;
    medicineId: string;
    batchNo: string;
    expiryDate: Date;
    cost: number;
    price: number;
    quantity: number;
  }> = [];

  for (let i = 0; i < createdMedicines.length; i++) {
    const med = createdMedicines[i];

    // Determine batch distribution:
    // Batch 1: Primary fresh batch (expires in 18-24 months)
    const freshExpiry = new Date(today.getTime() + (400 + (i % 200)) * 24 * 60 * 60 * 1000);
    const freshQty = 50 + (i % 8) * 15;

    // Check if batch already exists
    const bNo1 = `BN-${2400 + (i % 50)}-${batchIndex++}`;
    let b1 = await prisma.batch.findUnique({
      where: {
        medicineId_batchNo_expiryDate: {
          medicineId: med.id,
          batchNo: bNo1,
          expiryDate: freshExpiry,
        },
      },
    });

    if (!b1) {
      b1 = await prisma.batch.create({
        data: {
          pharmacyId: pharmacy.id,
          medicineId: med.id,
          batchNo: bNo1,
          expiryDate: freshExpiry,
          purchasePrice: new Decimal(med.cost).toFixed(2),
          salePrice: new Decimal(med.price).toFixed(2),
          quantity: freshQty,
        },
      });
      await prisma.stockMovement.create({
        data: {
          pharmacyId: pharmacy.id,
          batchId: b1.id,
          type: StockMovementType.OPENING_STOCK,
          quantityChange: freshQty,
        },
      });
    }

    createdBatches.push({
      id: b1.id,
      medicineId: med.id,
      batchNo: b1.batchNo,
      expiryDate: b1.expiryDate,
      cost: med.cost,
      price: med.price,
      quantity: b1.quantity,
    });

    // For every 4th medicine, seed an expiring soon batch (15-25 days)
    if (i % 4 === 0) {
      const expiringDate = new Date(today.getTime() + (15 + (i % 12)) * 24 * 60 * 60 * 1000);
      const expiringQty = 20 + (i % 5) * 5;
      const bNo2 = `BN-EXP30-${batchIndex++}`;

      let b2 = await prisma.batch.findUnique({
        where: {
          medicineId_batchNo_expiryDate: {
            medicineId: med.id,
            batchNo: bNo2,
            expiryDate: expiringDate,
          },
        },
      });

      if (!b2) {
        b2 = await prisma.batch.create({
          data: {
            pharmacyId: pharmacy.id,
            medicineId: med.id,
            batchNo: bNo2,
            expiryDate: expiringDate,
            purchasePrice: new Decimal(med.cost).toFixed(2),
            salePrice: new Decimal(med.price).toFixed(2),
            quantity: expiringQty,
          },
        });
        await prisma.stockMovement.create({
          data: {
            pharmacyId: pharmacy.id,
            batchId: b2.id,
            type: StockMovementType.OPENING_STOCK,
            quantityChange: expiringQty,
          },
        });
      }

      createdBatches.push({
        id: b2.id,
        medicineId: med.id,
        batchNo: b2.batchNo,
        expiryDate: b2.expiryDate,
        cost: med.cost,
        price: med.price,
        quantity: b2.quantity,
      });
    }

    // For every 6th medicine, seed an expired batch (for write-off testing!)
    if (i % 6 === 0) {
      const pastDate = new Date(today.getTime() - (20 + (i % 30)) * 24 * 60 * 60 * 1000);
      const expiredQty = 10 + (i % 4) * 5;
      const bNo3 = `BN-EXPIRED-${batchIndex++}`;

      let b3 = await prisma.batch.findUnique({
        where: {
          medicineId_batchNo_expiryDate: {
            medicineId: med.id,
            batchNo: bNo3,
            expiryDate: pastDate,
          },
        },
      });

      if (!b3) {
        b3 = await prisma.batch.create({
          data: {
            pharmacyId: pharmacy.id,
            medicineId: med.id,
            batchNo: bNo3,
            expiryDate: pastDate,
            purchasePrice: new Decimal(med.cost).toFixed(2),
            salePrice: new Decimal(med.price).toFixed(2),
            quantity: expiredQty,
          },
        });
        await prisma.stockMovement.create({
          data: {
            pharmacyId: pharmacy.id,
            batchId: b3.id,
            type: StockMovementType.OPENING_STOCK,
            quantityChange: expiredQty,
          },
        });
      }
    }
  }

  // 7. Seed Sample Purchases
  console.log("Seeding sample purchases...");
  const cashierId = userMap.get(UserRole.CASHIER) || DEMO_USERS[2].id;
  const managerId = userMap.get(UserRole.MANAGER) || DEMO_USERS[1].id;

  const sampleSuppliers = supplierIds.slice(0, 3);
  for (let sIdx = 0; sIdx < sampleSuppliers.length; sIdx++) {
    const sId = sampleSuppliers[sIdx];
    const pDate = new Date(today.getTime() - (10 + sIdx * 5) * 24 * 60 * 60 * 1000);
    const invNo = `SUP-INV-2026-${100 + sIdx}`;

    const existingPur = await prisma.purchase.findFirst({
      where: { pharmacyId: pharmacy.id, supplierInvoiceNo: invNo },
    });

    if (!existingPur) {
      const pur = await prisma.purchase.create({
        data: {
          pharmacyId: pharmacy.id,
          supplierId: sId,
          supplierInvoiceNo: invNo,
          purchaseDate: pDate,
          totalAmount: "4500.00",
          paidAmount: "4500.00",
          createdBy: managerId,
        },
      });

      // Link 3 sample purchase items
      for (let pi = 0; pi < 3; pi++) {
        const batch = createdBatches[(sIdx * 3 + pi) % createdBatches.length];
        await prisma.purchaseItem.create({
          data: {
            purchaseId: pur.id,
            batchId: batch.id,
            quantity: 50,
            unitCost: new Decimal(batch.cost).toFixed(2),
          },
        });
      }
    }
  }

  // 8. Seed Historical Completed Sales for last 7 days
  console.log("Seeding historical completed sales across 7 days for analytics...");

  const existingSalesCount = await prisma.sale.count({
    where: { pharmacyId: pharmacy.id },
  });

  if (existingSalesCount < 10) {
    let invoiceCounter = 1;

    for (let dayOffset = 6; dayOffset >= 0; dayOffset--) {
      const saleDate = new Date(today.getTime() - dayOffset * 24 * 60 * 60 * 1000 + 12 * 60 * 60 * 1000);
      const salesCountForDay = 4 + (dayOffset % 3);

      for (let s = 0; s < salesCountForDay; s++) {
        const invNo = `INV-2026-${String(invoiceCounter++).padStart(6, "0")}`;

        // Select 2 random non-expired batches with quantity > 10
        const eligibleBatches = createdBatches.filter(
          (b) => b.expiryDate > today && b.quantity > 10,
        );
        const bA = eligibleBatches[(s * 2) % eligibleBatches.length];
        const bB = eligibleBatches[(s * 2 + 1) % eligibleBatches.length];

        const qtyA = 2 + (s % 3);
        const qtyB = 1 + (s % 2);

        const priceA = new Decimal(bA.price);
        const priceB = new Decimal(bB.price);

        const lineTotalA = priceA.mul(qtyA);
        const lineTotalB = priceB.mul(qtyB);
        const subtotal = lineTotalA.add(lineTotalB);

        const discount = (s % 2 === 0) ? subtotal.mul(0.05).toDecimalPlaces(2) : new Decimal(0);
        const total = subtotal.sub(discount);

        const paymentMethods: PaymentMethod[] = [
          PaymentMethod.CASH,
          PaymentMethod.BKASH,
          PaymentMethod.CARD,
          PaymentMethod.NAGAD,
        ];
        const payMethod = paymentMethods[s % paymentMethods.length];

        const sale = await prisma.sale.create({
          data: {
            pharmacyId: pharmacy.id,
            invoiceNo: invNo,
            soldBy: cashierId,
            subtotal: subtotal.toFixed(2),
            discountAmount: discount.toFixed(2),
            vatAmount: "0.00",
            total: total.toFixed(2),
            paymentMethod: payMethod,
            amountReceived: payMethod === PaymentMethod.CASH ? total.add(10).toFixed(2) : null,
            status: SaleStatus.COMPLETED,
            soldAt: saleDate,
          },
        });

        // Deduct from batches and record movements
        await prisma.batch.update({
          where: { id: bA.id },
          data: { quantity: { decrement: qtyA } },
        });
        bA.quantity -= qtyA;
        await prisma.stockMovement.create({
          data: {
            pharmacyId: pharmacy.id,
            batchId: bA.id,
            type: StockMovementType.SALE,
            quantityChange: -qtyA,
            referenceType: "sale",
            referenceId: sale.id,
            userId: cashierId,
            createdAt: saleDate,
          },
        });
        await prisma.saleItem.create({
          data: {
            saleId: sale.id,
            batchId: bA.id,
            medicineId: bA.medicineId,
            quantity: qtyA,
            unitPrice: priceA.toFixed(2),
            unitCost: new Decimal(bA.cost).toFixed(2),
            lineTotal: lineTotalA.toFixed(2),
          },
        });

        await prisma.batch.update({
          where: { id: bB.id },
          data: { quantity: { decrement: qtyB } },
        });
        bB.quantity -= qtyB;
        await prisma.stockMovement.create({
          data: {
            pharmacyId: pharmacy.id,
            batchId: bB.id,
            type: StockMovementType.SALE,
            quantityChange: -qtyB,
            referenceType: "sale",
            referenceId: sale.id,
            userId: cashierId,
            createdAt: saleDate,
          },
        });
        await prisma.saleItem.create({
          data: {
            saleId: sale.id,
            batchId: bB.id,
            medicineId: bB.medicineId,
            quantity: qtyB,
            unitPrice: priceB.toFixed(2),
            unitCost: new Decimal(bB.cost).toFixed(2),
            lineTotal: lineTotalB.toFixed(2),
          },
        });
      }
    }

    // Set invoice counter
    await prisma.invoiceCounter.upsert({
      where: {
        pharmacyId_year: {
          pharmacyId: pharmacy.id,
          year: 2026,
        },
      },
      update: { lastNumber: invoiceCounter },
      create: {
        pharmacyId: pharmacy.id,
        year: 2026,
        lastNumber: invoiceCounter,
      },
    });
  }

  // 9. Initial Audit Log
  await prisma.auditLog.create({
    data: {
      pharmacyId: pharmacy.id,
      action: "DEMO_DATABASE_SEEDED",
      entityType: "system",
      metadata: {
        medicinesCount: medicinesSeedData.length,
        batchesCount: createdBatches.length,
        suppliersCount: suppliersData.length,
      },
    },
  });

  console.log("PharmaDesk Demo Database seeded successfully!");
  console.log(`- Pharmacy: ${pharmacy.name}`);
  console.log(`- Demo logins: admin@demo.com, manager@demo.com, cashier@demo.com (Password: AdminDemo#2026 / ManagerDemo#2026 / CashierDemo#2026)`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
