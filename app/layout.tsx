import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "XEDRION AI — Search beyond limits",
  description: "A worldwide AI search engine with sourced answers, built for curious minds everywhere.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}