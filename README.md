# Wild Deck

A multiplayer card game for 2–8 players. Invite friends by link, add bots to fill empty seats, and play in English or Ukrainian. This independent project uses an original 148-card deck and custom rules. It is not affiliated with Mattel.

## Play locally

Use npm from the repository root. Node.js 24 is recommended. The development dependency pins a project-local Node 24 runtime for npm scripts, so Windows installations with Node 22.3 can also run the project. Keep npm install scripts enabled.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000), choose a nickname and avatar, and create a room. Add a bot for a solo game. To test two players on one device, open the invitation in a separate browser profile. Tabs in the same profile share the room token.

## Local commands

- After pulling changes, stop any older dev process and run `npm ci` once. If PowerShell blocks npm.ps1, use `npm.cmd`.
- Run `npm run dev -- --port 3100` if port 3000 is occupied. Do not run two development servers in the same checkout.
- Run `npm run preview` for an optimized local build. Use [Cloudflare Quick Tunnel](docs/tunnel.md) to test with friends without buying a domain.
- For `ERR_REQUIRE_ESM` in Tailwind, check that dependencies were installed from the root with dev dependencies and install scripts enabled. Use Node 24 if your environment overrides the npm runtime.

## Watch a live demo

With the local game running on port 3000, run `npm run demo` in another terminal. Two isolated Chrome windows show automated players alongside two server bots. Rematches start automatically. Press P in either window to toggle manual play for both seats. Server timers and bots keep running. Close each window separately when finished. Set GAME_URL for another localhost port.

## Room settings

Each player starts with seven cards, including on rematches. Choose **Classic** to disable all three options, **Advanced** to enable them, or **Custom** to set them independently.

- **Multiple cards** lets you play cards of the same rank together. The final card sets the color. Each card applies its effect. Skips wrap around the table, each exchange passes another random card, and pairs of reverses cancel out.
- **Draw until a match** keeps drawing until the first playable card or an empty reserve. With this option off, draw one. If a manual draw ends on a playable card, play just that card or pass without drawing again. Penalty draws and automatic timeout draws always end the turn.
- **Penalty stacking** is an optional house rule for any combination. Same rank lets you play +2 on +2 or +4 on +4. Escalating also allows +4 on +2, never +2 on +4. Compare the last card, regardless of the total. Four +2 cards make +8, four +4 cards make +16. Drawing or timing out collects the accumulated penalty and passes the turn. With stacking disabled, the next player immediately draws and skips a turn.

A +2 has a fixed color. Both +4 and the color-change card let you choose the next color once after discarding. If you time out, the game picks your most common remaining color. Only +4 adds a penalty. Call **Last!** before playing down to one card or immediately afterward. Until the next valid move, an opponent can press **Catch!** to make the player draw two cards. The first response accepted by the server wins. An unchallenged player receives no penalty. Bots can miss calls and respond with a randomized delay. The full rules are available in the game.

## Architecture

| Path                           | Responsibility                                                  |
| ------------------------------ | --------------------------------------------------------------- |
| [apps/web](apps/web)           | Next.js interface, room API and integration tests               |
| [packages/game](packages/game) | Turn validation, dealing, recycling, timeouts and bot decisions |
| [tests](tests)                 | Browser checks with two isolated sessions                       |

### Live rooms

The custom Node server serves Next.js, HTTP `POST /api` and WebSocket `/live` on one port. Use the workspace scripts so both transports share one room store. Configure proxies and tunnels to preserve the public Host header and forward WebSocket upgrades on that port.

Create, join and reload use HTTP. When the response advertises `live: true`, the browser sends a `subscribe` frame with the room ID and private seat key within six seconds. Keep the key private. Each seat receives only its own hand. Direct action responses carry `reply: true`. Room updates, including bot moves and expired turns, arrive automatically. Polling stops after subscription. On disconnect, visible clients resume HTTP polling and reconnect with exponential backoff from 500 ms to 15 seconds. Unacknowledged moves are never replayed.

### Request limits

Rolling quotas are local to the server process. Per IP, allow 5 creates, 30 joins, 60 WebSocket upgrades and 120 other unauthenticated requests per minute. Only on Render does the server use the final valid IP at the end of X-Forwarded-For. Local tunnels can share a single IP budget.

Each verified seat shares its limits across tabs and transports. Allow 10 polls and 10 actions per second, with additional limits of 5 catches per second, 10 bot additions per minute and 5 round starts per minute. HTTP 429 includes `Retry-After` in seconds. Game responses include `retryAfter` on either transport. Payloads are limited to 8 KiB.

The [Tailwind theme](apps/web/app/theme.css) defines shared colors. The browser remembers manual theme and language selections. Keep interface translations in [i18n.ts](apps/web/app/i18n.ts) and dynamic game messages in [messages.ts](apps/web/app/messages.ts).

## Deployment

For a production build, run `npm run build` followed by `npm start`. For Docker, run `docker build -t wild-deck .` and `docker run --rm -p 3000:3000 wild-deck`. A single Node.js process stores rooms in memory. Restarting it clears those rooms.

### Search and sharing

Set `SITE_URL` to the public HTTPS origin before building. The site falls back to the Render `RENDER_EXTERNAL_URL` variable. The canonical URL and sitemap use that origin. Invitation pages request no indexing. The server renders game metadata and a social preview image.

### Render Free

Import `render.yaml` as a Blueprint for one free Docker web service. Render assigns a public subdomain. Use the generated HTTPS address when creating rooms. This configuration stores live rooms in memory. Sleep, restart and redeployment end all active games. No account database or match history is required. Automatic deployment is disabled.

### Capacity and privacy

One process holds up to 50 rooms, including rooms reserved for reconnects. The five-minute grace period starts when the last authenticated socket disconnects or the last authenticated HTTP request completes, whichever is later. Bots do not keep rooms alive. Renewing an existing session does not require an extra room. Expired entries are evicted on access, on room creation and by the 25-second heartbeat even when no requests arrive. This limit is not a throughput guarantee. The privacy dialog describes browser storage and server lifetime. Before public launch, confirm operator contact information, provider log retention and branding rights.

## Rematch checks

Run `npm run test:rematches` against a local server to play five rounds in one room using eight independent seat tokens. The test checks hand counts, settings, turn synchronization and winner agreement across all eight clients.

## Contributing

Run `npm run test:all` with a local server already running for all unit, browser and multiplayer checks. Run `npm run test:live` for protocol checks alone. The tests create temporary rooms and can pause to respect rolling quotas. Restart the local preview to clear them.

Use English for documentation, code comments, commit messages, issues and pull requests. Keep player-facing text available in both supported languages. Follow [Conventional Commits](https://www.conventionalcommits.org/) for new changes, for example `fix(game): preserve the top discard when recycling cards`.

```sh
git config core.hooksPath .githooks
npm run format
npm run format:check
npm test
npm run build
```

The pre-commit hook checks formatting without staging files. Run `npm run test:browser` in a second terminal with Chrome installed and the server running. Override `GAME_URL` or `BROWSER_CHANNEL` when needed. Include reproduction steps and test results in pull requests.
