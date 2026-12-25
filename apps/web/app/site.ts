export const siteName = "UNO Friends";
export const title = "UNO Friends — карткова гра онлайн для 2–8 гравців";
export const description =
  "Створи кімнату, запроси друзів за посиланням або додай ботів. Обирай власні правила гри та грай українською чи англійською.";
const url = process.env.SITE_URL || process.env.URL;
export const siteURL = url ? new URL(url) : undefined;
