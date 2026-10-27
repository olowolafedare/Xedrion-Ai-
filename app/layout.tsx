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
        {children}
      </body>
    </html>
  );
}
