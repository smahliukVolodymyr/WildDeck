# Test Wild Deck with friends

A [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) provides a temporary public HTTPS link without a custom domain. Anyone with the link can reach the local game. Only share it with testers.

## One-time setup

On Windows, install the official package from WinGet and reopen PowerShell.

```powershell
winget install --id Cloudflare.cloudflared --exact --source winget
cloudflared --version
```

Install [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) for your operating system. On Windows, put the official executable named `cloudflared.exe` in a folder on PATH and reopen PowerShell. Verify with `cloudflared --version`. No Cloudflare token or account is needed for a Quick Tunnel.

## Start a session

From the repository root in terminal 1, use a production preview.

```sh
npm ci
npm run preview
```

Leave that terminal running. In terminal 2, from the same folder, run

```sh
npm run tunnel:check
npm run tunnel
```

The check validates the local production page and CLI without opening a tunnel. The second command runs `cloudflared tunnel --url http://127.0.0.1:3000`. For another port, set the same PORT in both terminals before starting. In PowerShell use `$env:PORT="3100"`.

Open the generated `https://…trycloudflare.com` address yourself, **then create a room** and share its invite. A localhost link will not work for friends. Room keys are scoped to the browser and origin. Use the same public URL to reconnect.

## Stop and troubleshoot

Press Ctrl+C in terminal 2 to close public access, then Ctrl+C in terminal 1 to end all rooms. A new tunnel gets a new URL. Never expose the development server. If cloudflared reports a configuration conflict, check Cloudflare's Quick Tunnel documentation for the local configuration file limitation. Do not delete an existing tunnel configuration.
