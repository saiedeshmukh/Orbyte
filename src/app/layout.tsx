import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ORBYTE — The Competition Command Center",
  description:
    "Every Opportunity. One Orbit. Zero Missed Moments. Track competitions, rounds, tasks, deadlines, and results.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" className="h-full antialiased">
      <body className="min-h-full bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
        {children}
      </body>
    </html>
  );
}
