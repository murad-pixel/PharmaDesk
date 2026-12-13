# PharmaDesk
# 💊 PharmaDesk

### Modern Pharmacy Management & Sales Recording System

PharmaDesk is a web-based pharmacy management system designed to simplify daily medical store operations. It helps pharmacy owners and staff manage medicines, inventory, suppliers, purchases, sales, and stock records through a centralized platform.

The project focuses on making pharmacy operations more organized, efficient, and reliable.

---

## ✨ Key Features

- **Dashboard & Management** – Centralized pharmacy management.
- **Medicine Management** – Manage medicine names, generic names, manufacturers, categories, strengths, and dosage forms.
- **Inventory Management** – Track medicine quantities, batches, and stock movements.
- **Expiry Tracking** – Store batch-wise expiry dates to help monitor expiring medicines.
- **Sales Management** – Record medicine sales and generate unique invoice numbers.
- **Purchase Management** – Maintain purchase records and supplier information.
- **Supplier Management** – Organize supplier details and purchase history.
- **Role-Based Access** – Support for Admin, Manager, and Cashier roles.
- **Payment Methods** – Support for Cash, bKash, Nagad, and Card.
- **Stock Alerts** – Configure reorder levels and low-stock thresholds.
- **Audit Logs** – Maintain records of important system activities.
- **Data Import Support** – Import workflow with preview records.

---

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| Next.js 16 | Full-stack web framework |
| React 19 | User interface |
| TypeScript | Type-safe development |
| Tailwind CSS 4 | Styling |
| PostgreSQL | Relational database |
| Prisma ORM | Database management |
| React Query | Server-state management |
| React Hook Form | Form management |
| Zod | Data validation |
| Recharts | Data visualization |
| Vitest | Unit testing |
| Playwright | End-to-end testing |
| Docker | Local database environment |

---

## 📂 Project Structure

```text
PharmaDesk/
│
├── docs/                  # Project documentation
├── prisma/                # Database schema and migrations
│   └── seed.ts            # Demo data seeding
│
├── src/                   # Application source code
│
├── tests/                 # Application tests
│
├── .github/
│   └── workflows/         # GitHub Actions
│
├── .env.example           # Environment variables example
├── docker-compose.yml     # PostgreSQL configuration
├── package.json           # Dependencies and scripts
├── next.config.ts         # Next.js configuration
├── tsconfig.json          # TypeScript configuration
└── README.md
```

---

## 🚀 Getting Started

Follow these instructions to run PharmaDesk locally.

### Prerequisites

Make sure you have installed:

- Node.js 20.9 or later
- npm
- Docker and Docker Compose
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/murad-pixel/PharmaDesk.git
```

### 2. Navigate to the Project

```bash
cd PharmaDesk
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create your environment file:

```bash
cp .env.example .env
```

Update the environment variables according to your local configuration.

### 5. Start PostgreSQL

Run the database using Docker Compose:

```bash
docker compose up -d
```

### 6. Generate Prisma Client

```bash
npx prisma generate
```

### 7. Run Database Migrations

```bash
npx prisma migrate dev
```

### 8. Seed Demo Data (Optional)

```bash
npm run seed:demo
```

### 9. Start the Development Server

```bash
npm run dev
```

Open your browser and visit:

**http://localhost:3000**

---

## ⚙️ Environment Variables

The project uses the following environment variables:

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection URL |
| `DIRECT_URL` | Direct database connection for Prisma migrations |
| `JWT_SECRET` | Secret key for authentication |
| `SESSION_HOURS` | Session duration |
| `LOGIN_MAX_ATTEMPTS` | Maximum login attempts |
| `APP_URL` | Application URL |
| `DEMO_MODE` | Enables demo mode configuration |
| `NEXT_PUBLIC_APP_NAME` | Application name |

**Important:** Never commit your actual `.env` file or production secrets to GitHub.

---

## 🧪 Testing & Development

Run the following commands for development and quality checks.

| Command | Description |
|---|---|
| `npm run dev` | Start development server |
| `npm run build` | Build production application |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Check TypeScript types |
| `npm run test` | Run unit tests |
| `npm run test:watch` | Run tests in watch mode |
| `npm run test:e2e` | Run Playwright end-to-end tests |

---

## 🗄️ Database

PharmaDesk uses PostgreSQL with Prisma ORM.

The database schema includes:

- Pharmacy
- Users
- Categories
- Medicines
- Suppliers
- Batches
- Purchases
- Purchase Items
- Sales
- Sale Items
- Stock Movements
- Invoice Counters
- Audit Logs
- Rate Limits
- Import Previews

The database is designed to organize pharmacy operations and maintain relationships between medicines, inventory, purchases, and sales.

---

## 🔐 Security

The project includes security-related components such as:

- Password hashing with bcrypt.
- JWT-based authentication support.
- Role-based user permissions.
- Login attempt limits.
- Session configuration.
- Audit logging.

---

## 🤝 Contributing

Contributions, suggestions, and improvements are welcome!

1. Fork the repository.
2. Create a new branch.

```bash
git checkout -b feature/your-feature-name
```

3. Commit your changes.

```bash
git commit -m "Add: your feature description"
```

4. Push your branch.

```bash
git push origin feature/your-feature-name
```

5. Open a Pull Request.

---

## 📌 Project Information

| Detail | Information |
|---|---|
| Project Name | PharmaDesk |
| Category | Pharmacy Management System |
| Repository | [GitHub - PharmaDesk](https://github.com/murad-pixel/PharmaDesk) |
| License | Not specified |

---

## 👨‍💻 Author

**Murad Hosaain**

GitHub: [@murad-pixel](https://github.com/murad-pixel)

## https://hardwarelab.netlify.app
---

<p align="center">
  <b>PharmaDesk</b><br>
  Making Pharmacy Management Simpler and Smarter. 💊
</p>
