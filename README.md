# UNO Friends

A multiplayer card game for 2–8 players. Invite friends by link, add bots to fill empty seats, and play in English or Ukrainian. This independent project uses an original 148-card deck and custom rules. It is not affiliated with Mattel.

## Play locally

Use Node.js 24 and npm from the repository root.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000), choose a nickname and avatar, and create a room. Add a bot for a solo game. To test two players on one device, open the invitation in a separate browser profile. Tabs in the same profile share the room token.

## Watch a live demo

With the local game running on port 3000, run `npm run demo` in another terminal. Two isolated Chrome windows show automated players alongside two server bots. Rematches start automatically. Press P in either window to toggle manual play for both seats. Server timers and bots keep running. Close each window separately when finished. Set GAME_URL for another localhost port.

## Room settings

Each player starts with seven cards, including on rematches. Choose **Classic** to disable all three options, **Advanced** to enable them, or **Custom** to set them independently.

- **Multiple cards** lets you play cards of the same rank together. The final card sets the color. Play colorless cards individually.
- **Draw until a match** keeps drawing until the first playable card or an empty reserve. Otherwise, draw one to pass.
- **Penalty stacking** is an optional house rule for any combination. Respond to a +2 with another +2 or to a +4 with another +4. Play one penalty card at a time. Drawing or timing out collects the accumulated penalty and passes the turn. With stacking disabled, the next player immediately draws and skips a turn.

A +2 has a fixed color. Both +4 and the color-change card let you choose the next color before confirming your move. Only +4 adds a penalty. Call **UNO!** before playing down to one card or immediately afterward. Until the next valid move, an opponent can press **Catch!** to make the player draw two cards. The first response accepted by the server wins. An unchallenged player receives no penalty. Bots can miss calls and respond with a randomized delay. The full rules are available in the game.

## Architecture

| Path                           | Responsibility                                                  |
| ------------------------------ | --------------------------------------------------------------- |
| [apps/web](apps/web)           | Next.js interface, room API and integration tests               |
| [packages/game](packages/game) | Turn validation, dealing, recycling, timeouts and bot decisions |
| [tests](tests)                 | Browser checks with two isolated sessions                       |

The server validates turns and returns only the requesting player's hand. Keep the room token private. Reloading restores a seat on the same browser and origin. The server advances expired turns on the next request. Visible clients poll every 1.5 seconds during play, every 4 seconds in the lobby and every 8 seconds after a win.

The [Tailwind theme](apps/web/app/theme.css) defines shared colors. The browser remembers manual theme and language selections. Keep interface translations in [i18n.ts](apps/web/app/i18n.ts) and dynamic game messages in [messages.ts](apps/web/app/messages.ts).

## Deployment

For a production build, run `npm run build` followed by `npm start`. For Docker, run `docker build -t uno-friends .` and `docker run --rm -p 3000:3000 uno-friends`. A single Node.js process stores rooms in memory. Restarting it clears those rooms.

### Search and sharing

Set `SITE_URL` to the public HTTPS origin before building. The site falls back to the Netlify `URL` variable. The canonical URL and sitemap use that origin. Invitation pages request no indexing. The server renders game metadata and a social preview image.

### Render Free

Import `render.yaml` as a Blueprint for one free Docker web service. Render assigns a public subdomain. Use the generated HTTPS address when creating rooms. This configuration stores live rooms in memory. Sleep, restart and redeployment end all active games. No account database or match history is required. Automatic deployment is disabled.

### Netlify

1. Import the repository with the root as the base directory and `apps/web` as the package directory. [netlify.toml](netlify.toml) defines the build command and publish directory.
2. Set `BARVA_STORE=blobs` for Functions. The API uses [Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/) with strong consistency and conditional writes. No personal token belongs in the client.
3. Verify joining, simultaneous moves and reloading on the deployed site before sharing invitations. The cloud configuration has not yet been verified on a live deployment.

Monitor [plan usage](https://www.netlify.com/pricing/). Eight visible players generate roughly 19,200 polling requests per hour of active play, in addition to moves, assets, bandwidth and compute. Cloud rooms currently have no automatic cleanup. Add retention and request limits before a wider rollout.

## Contributing

Use English for documentation, code comments, commit messages, issues and pull requests. Keep player-facing text available in both supported languages. Follow [Conventional Commits](https://www.conventionalcommits.org/) for new changes, for example `fix(game): preserve the top discard when recycling cards`.

```sh
git config core.hooksPath .githooks
npm run format
npm run format:check
npm test
npm run build
```

The pre-commit hook checks formatting without staging files. Run `npm run test:browser` in a second terminal with Chrome installed and the server running. Override `GAME_URL` or `BROWSER_CHANNEL` when needed. Include reproduction steps and test results in pull requests.
