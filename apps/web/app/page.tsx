import type { Metadata } from "next";
import GameClient from "./game-client";
import { siteName, description, siteURL } from "./site";

type PageProps = { searchParams: Promise<{ room?: string | string[] }> };
export async function generateMetadata({
  searchParams,
}: PageProps): Promise<Metadata> {
  const { room } = await searchParams;
  return room !== undefined ? { robots: { index: false, follow: false } } : {};
}
const game = {
  "@context": "https://schema.org",
  "@type": "VideoGame",
  name: siteName,
  description,
  url: siteURL?.href,
  inLanguage: ["uk", "en"],
  gamePlatform: "Web browser",
  numberOfPlayers: { "@type": "QuantitativeValue", minValue: 2, maxValue: 8 },
  isAccessibleForFree: true,
};
export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(game).replace(/</g, "\\u003c"),
        }}
      />
      <GameClient />
    </>
  );
}
