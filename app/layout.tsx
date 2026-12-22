import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Acme Support | AI Operations Case Study",
  description:
    "An FDE case study exploring AI-assisted support triage, deterministic safeguards, human review, and operational evaluation.",
  applicationName: "Acme Support Operations",
  robots: { index: true, follow: true }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
