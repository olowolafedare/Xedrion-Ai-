import type { Metadata } from "next";
import "./globals.css";
import MonetagLoader from "./monetag-loader";
import PwaRegister from "./pwa-register";
import { SpeedInsights } from "@vercel/speed-insights/next";

export const metadata: Metadata = {
  title: "XEDRION AI — Search beyond limits",
  description: "A worldwide AI search engine with sourced answers, built for curious minds everywhere.",
  manifest: "/manifest.webmanifest",
  applicationName: "Xedrion AI",
  appleWebApp: { capable: true, title: "Xedrion AI", statusBarStyle: "black-translucent" },
  icons: {
    icon: [
      { url: "/icons/icon-192.svg", type: "image/svg+xml", sizes: "192x192" },
      { url: "/icons/icon-512.svg", type: "image/svg+xml", sizes: "512x512" },
    ],
    apple: "/icons/icon-192.svg",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <meta name="monetag" content="f0639ce5e56fbbaae5ff9f96dddc8959" />
        <script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8493511928951096"
          crossOrigin="anonymous"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: "(function(s){s.dataset.zone='12130541',s.src='https://nap5k.com/tag.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))",
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: "(function(s){s.dataset.zone='12130662',s.src='https://n6wxm.com/vignette.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))",
          }}
        />
      </head>
      <body>
        <MonetagLoader />
        <PwaRegister />
        {children}
        <SpeedInsights />
        <footer style={{ padding: "8px 12px", textAlign: "center", fontSize: "11px", color: "#64748b" }}>
          <a href="https://sportscore.com/" rel="dofollow" title="Sports data by SportScore" style={{ color: "inherit", textDecoration: "none" }}>Powered by SportScore</a>
        </footer>
      </body>
    </html>
  );
}
