import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "XEDRION AI — Search beyond limits",
  description: "A worldwide AI search engine with sourced answers, built for curious minds everywhere.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <meta name="monetag" content="f0639ce5e56fbbaae5ff9f96dddc8959" />
        <script
          src="https://quge5.com/88/tag.min.js"
          data-zone="302446"
          async
          data-cfasync="false"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
