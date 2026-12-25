export const siteName = "Wild Deck";
export const title = "Wild Deck — карткова гра онлайн для 2–8 гравців";
export const description =
  "Створи кімнату, запроси друзів за посиланням або додай ботів. Обирай власні правила гри та грай українською чи англійською.";
const url = process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL;
export const siteURL = url ? new URL(url) : undefined;
