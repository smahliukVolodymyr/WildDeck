import "./style.css";
import "./board.css";
import { siteURL, title, description, siteName } from "./site";
import type { Metadata } from "next";
export const metadata: Metadata = {
  metadataBase: siteURL,
  title,
  description,
  applicationName: siteName,
  other: {
    "wild-deck-build":
      process.env.NODE_ENV === "production" ? "production" : "development",
  },
  openGraph: {
    type: "website",
    locale: "uk_UA",
    siteName,
    title,
    description,
    url: siteURL,
  },
  twitter: { card: "summary_large_image", title, description },
  alternates: siteURL ? { canonical: siteURL } : undefined,
  referrer: "no-referrer",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uk" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{document.documentElement.dataset.theme=localStorage.getItem("wild-deck-theme")||(matchMedia("(prefers-color-scheme:light)").matches?"light":"dark")}catch{}`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
