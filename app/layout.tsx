import type { Metadata } from "next";
import "./globals.css";
import MonetagLoader from "./monetag-loader";

export const metadata: Metadata = {
  title: "XEDRION AI — Search beyond limits",
  description: "A worldwide AI search engine with sourced answers, built for curious minds everywhere.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <meta name="monetag" content="f0639ce5e56fbbaae5ff9f96dddc8959" />

      </head>
      <body>
        <MonetagLoader />
        {children}
      </body>
    </html>
  );
}
