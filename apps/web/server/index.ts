import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { parseArgs } from "node:util";

import { dispatch } from "./game";
import { clientIp } from "./limits";
import { installLive, publish, maxBytes, sameOrigin } from "./live";

async function api(req: IncomingMessage, res: ServerResponse) {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.writeHead(405).end();
  if (!sameOrigin(req)) return res.writeHead(403).end();
  try {
    const chunks: Buffer[] = [];
    let bytes = 0;
    for await (const chunk of req) {
      bytes += chunk.length;
      if (bytes > maxBytes) return res.writeHead(413).end();
      chunks.push(chunk);
    }
    let body;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      // Invalid JSON still consumes the anonymous request budget.
      body = null;
    }
    const { status, data } = dispatch(body, clientIp(req), publish);
    if ("retryAfter" in data && data.retryAfter)
      res.setHeader("Retry-After", data.retryAfter);
    res.writeHead(status).end(JSON.stringify(data));
  } catch {
    res.writeHead(400).end(JSON.stringify({ error: "Invalid request" }));
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      dev: { type: "boolean" },
      port: { type: "string", short: "p" },
      hostname: { type: "string", short: "H" },
    },
  });
  const port = Number(values.port ?? process.env.PORT ?? 3000);
  const hostname = values.hostname ?? "0.0.0.0";
  const dev = !!values.dev;
  Object.assign(process.env, { NODE_ENV: dev ? "development" : "production" });
  const { default: next } = await import("next");
  const app = next({ dev, webpack: true, port, hostname });
  await app.prepare();
  const handle = app.getRequestHandler();
  const server = createServer((req, res) => {
    if (req.url?.split("?")[0] === "/api") void api(req, res);
    else void handle(req, res);
  });
  installLive(server);
  server.listen(port, hostname, () =>
    console.log("Wild Deck listening on port", port),
  );
}
main().catch((error) => {
  console.error(error);
  process.exit(1);
});
