import bcrypt from "bcryptjs";

const BCRYPT_COST = 12;

// Pre-computed bcrypt hash used for constant-time comparison when an email does not exist.
const DUMMY_BCRYPT_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKcEeO9u6Q7q4v9f0e2n9tZ8B7C2vL8rS6k9m";

const COMMON_PASSWORDS = new Set([
  "1234567890",
  "12345678901",
  "123456789012",
  "password12",
  "password123",
  "password1234",
  "qwerty1234",
  "qwerty12345",
  "admin12345",
  "admin123456",
  "pharmadesk",
  "pharmadesk1",
  "welcome123",
  "letmein123",
  "iloveyou12",
  "aaaaaaaaaa",
]);

export function validatePasswordPolicy(password: string): string | null {
  if (password.length < 10) {
    return "Password must be at least 10 characters long";
  }
  if (password.length > 128) {
    return "Password must be at most 128 characters long";
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    return "This password is too common; please choose a stronger one";
  }
  return null;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(
  password: string,
  hash: string | null | undefined,
): Promise<boolean> {
  const targetHash = hash || DUMMY_BCRYPT_HASH;
  const matched = await bcrypt.compare(password, targetHash);
  return Boolean(hash) && matched;
}
