import Link from "next/link";
import { AlertTriangle } from "lucide-react";

export function classifyServerError(err: unknown): {
  title: string;
  hint: string;
} {
  const msg = err instanceof Error ? err.message : String(err);

  if (msg.includes("DATABASE_URL")) {
    return {
      title: "DATABASE_URL is not configured",
      hint: "Add DATABASE_URL in Vercel Project Settings → Environment Variables (Supabase Transaction Pooler URI on port 6543), then redeploy.",
    };
  }
  if (msg.includes("AUTH_SECRET")) {
    return {
      title: "AUTH_SECRET is missing or too short",
      hint: "Add AUTH_SECRET (at least 32 characters) in Vercel Project Settings → Environment Variables, then redeploy.",
    };
  }
  if (msg.includes("does not exist") || msg.includes("relation")) {
    return {
      title: "Database tables are not initialized",
      hint: "Run supabase/schema.sql in your Supabase SQL Editor and run `npm run seed`.",
    };
  }
  if (msg.includes("password authentication failed")) {
    return {
      title: "Database authentication failed",
      hint: "Check your DATABASE_URL password (special characters like %, @, , must be URL-encoded).",
    };
  }
  if (
    msg.includes("self-signed") ||
    msg.includes("certificate") ||
    msg.includes("SSL")
  ) {
    return {
      title: "Database SSL connection error",
      hint: "Ensure DATABASE_URL points to the Supabase Transaction Pooler (port 6543).",
    };
  }
  return {
    title: "Database Connection Unavailable",
    hint: `Check /api/health and Vercel Function logs for details. (${msg.slice(
      0,
      140
    )})`,
  };
}

export function DbErrorCard({ error }: { error: unknown }) {
  const { title, hint } = classifyServerError(error);
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        <p className="text-sm text-slate-600">{hint}</p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/api/health"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Check /api/health
          </Link>
          <Link
            href="/"
            className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
          >
            Retry Home
          </Link>
        </div>
      </div>
    </div>
  );
}
