export function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      "Missing required environment variable DATABASE_URL. Copy .env.example to .env.local and set DATABASE_URL to your Supabase Postgres pooler connection string."
    );
  }
  return url;
}

export function validateEnv(): void {
  requireDatabaseUrl();
  if (process.env.NODE_ENV === "production") {
    const secret = process.env.AUTH_SECRET?.trim();
    if (!secret || secret.length < 32) {
      throw new Error(
        "Missing or too-short environment variable AUTH_SECRET (must be at least 32 characters in production)."
      );
    }
  }
}
