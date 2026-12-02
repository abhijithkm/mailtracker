import type { Metadata } from "next";
import "./globals.css";
import { NavBar } from "@/components/nav";

export const metadata: Metadata = {
  title: "MailTracker — see who opens your email",
  description: "Self-hosted open & click tracking for Gmail.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">
        <NavBar />
        <main className="mx-auto w-full max-w-6xl px-5 pb-20 pt-6">{children}</main>
      </body>
    </html>
  );
}
