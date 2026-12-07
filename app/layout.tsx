import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TripSplit — Collaborative Group Trip & Expense Splitter",
  description:
    "Plan multi-stop group trips together, track shared expenses with late-joiner rules, and settle up fairly with minimized payments.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
