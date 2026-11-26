/**
 * Central UI string dictionary (English).
 * Kept in one place per PROJECT_REQUIREMENTS.md (A3) & UI_UX_DESIGN.md §6.9
 * so Bangla (or additional locales) can be added cleanly later.
 */
export const uiStrings = {
  app: {
    name: "PharmaDesk",
    tagline: "Pharmacy Inventory & Point of Sale",
    demoNotice:
      "Demo environment using synthetic data only — not for real clinical use.",
  },
  nav: {
    dashboard: "Dashboard",
    pos: "POS",
    sales: "Sales",
    inventory: "Inventory",
    batches: "Batches",
    expiry: "Expiry",
    adjust: "Adjust",
    medicines: "Medicines",
    medicinesList: "List",
    medicinesImport: "Import",
    purchases: "Purchases",
    purchasesList: "List",
    purchasesNew: "New",
    suppliers: "Suppliers",
    reports: "Reports",
    admin: "Admin",
    users: "Users",
    settings: "Settings",
    audit: "Audit",
    logout: "Sign out",
  },
  auth: {
    title: "Sign in to PharmaDesk",
    emailLabel: "Email address",
    passwordLabel: "Password",
    signIn: "Sign in",
    signingIn: "Signing in...",
    tryDemoTitle: "Try demo",
    tryDemoSubtitle: "One-click sign in with synthetic demo data",
    roles: {
      ADMIN: "Admin",
      MANAGER: "Manager",
      CASHIER: "Cashier",
    },
  },
  common: {
    loading: "Loading...",
    save: "Save",
    cancel: "Cancel",
    confirm: "Confirm",
    search: "Search",
    exportCsv: "Export CSV",
    print: "Print",
    noData: "No records found",
    retry: "Retry",
    statusOk: "OK",
    statusExpiring: "Expiring soon",
    statusLowStock: "Low stock",
    statusExpired: "Expired",
    statusOutOfStock: "Out of stock",
  },
  errors: {
    generic: "Something went wrong. Please try again.",
    unauthorized: "Please sign in to continue.",
    forbidden: "You do not have permission to perform this action.",
    notFound: "The requested record was not found.",
  },
} as const;

export type UiStrings = typeof uiStrings;
