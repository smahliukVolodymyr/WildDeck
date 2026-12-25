import { spawnSync } from "node:child_process";
const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw Error("Invalid PORT");
const url = "http://127.0.0.1:" + port;
const response = await fetch(url, {
  redirect: "error",
  signal: AbortSignal.timeout(7000),
}).catch(() => null);
const html = response?.ok ? await response.text() : "";
if (!html.includes('name="wild-deck-build" content="production"')) {
  console.error(
    "No Wild Deck production build at " +
      url +
      ". Start npm run preview in a separate terminal. Do not expose the dev server.",
  );
  process.exit(1);
}
console.log("Wild Deck preview found at " + url);
const version = spawnSync("cloudflared", ["--version"], { encoding: "utf8" });
if (version.status !== 0) {
  console.error(
    "Install cloudflared and restart your terminal. See docs/tunnel.md.",
  );
  process.exit(1);
}
console.log(version.stdout.trim());
if (!process.argv.includes("--check")) {
  console.log(
    "Anyone with the generated link can reach this game. Press Ctrl+C to stop.",
  );
  const tunnel = spawnSync("cloudflared", ["tunnel", "--url", url], {
    stdio: "inherit",
  });
  process.exitCode = tunnel.status ?? 1;
}
