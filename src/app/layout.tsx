import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import AppShell from "@/components/AppShell";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "ALTNEX · FTTP Project Intelligence",
  description: "AI-augmented FTTP project management & operational delivery engine",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="bg-app-bg text-neutral-100 antialiased font-sans">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}