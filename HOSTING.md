# Putting the store online with a Minecraft hosting panel

> Only needed for **automatic mode**. The normal site already runs on GitHub Pages. In `docs/index.html` set `mode: "razorpay"` before using this guide.

Most Minecraft hosts use a **Pterodactyl**-style panel. The store is a small Node.js program, so it
runs as its own "server" in the same panel, next to your Minecraft servers.

## 1. Create a Node.js server in your panel
- Create a new server and pick the **Node.js** egg/type (sometimes called "Generic Node.js" or "NodeJS").
  If you don't see it, ask your host's support to add a Node.js server. Most do this for free or cheap.
- Use **Node.js 18 or newer**. Around **256 MB RAM** is plenty.
- Put it on the **same node/location** as your Lifesteal and Survival servers if you can.

## 2. Upload the files
Either:
- **File Manager:** upload everything from the GitHub repo **except** `node_modules`
  (`server.js`, `package.json`, `package-lock.json`, `commands.json`, the `docs` folder), or
- **Git:** if the Node.js egg has a *Git Repo Address* setting, put
  `https://github.com/tahasajjad1919-cloud/OceaniaMC.git` there and restart. (A private repo
  also needs a GitHub username + access token in the egg's settings.)

Set the startup file to `server.js` (or the startup command to `npm start`).
The egg normally runs `npm install` for you on start.

## 3. Add your secrets (.env)
In the File Manager, create a file called `.env` (copy `.env.example`) and fill in:
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- RCON details (below)

Leave `PORT` out. The store automatically uses the port the panel gives it.

## 4. Connect RCON to your Minecraft servers
In **each** Minecraft server on the panel:
1. **Network** tab → **Create allocation** (add a second port). This is the RCON port.
2. In `server.properties`:
   ```
   enable-rcon=true
   rcon.port=<that new port>
   rcon.password=<long random password>
   ```
3. Restart the Minecraft server.

Then in the store's `.env`:
```
RCON_LIFESTEAL_HOST=<the Lifesteal server's IP shown in the panel>
RCON_LIFESTEAL_PORT=<Lifesteal RCON port>
RCON_LIFESTEAL_PASSWORD=<Lifesteal RCON password>
RCON_SURVIVAL_HOST=<the Survival server's IP shown in the panel>
RCON_SURVIVAL_PORT=<Survival RCON port>
RCON_SURVIVAL_PASSWORD=<Survival RCON password>
```
Use a **strong password**. On panels, the RCON port is usually reachable from the internet.

Test it: start the store. A paid test order should show `[deliver ...]` lines in the store console.

## 5. Give it a proper address with HTTPS (store.oceaniamc.fun)
The panel gives the store an address like `123.45.67.89:25601`. Razorpay needs a secure `https://`
address for real payments. The free way is **Cloudflare**:

1. Add `oceaniamc.fun` to a free Cloudflare account (cloudflare.com) and switch your domain's
   nameservers to Cloudflare's (where you bought the domain).
2. **DNS** → add an `A` record: name `store`, value = the store's IP from the panel, **Proxy ON** (orange cloud).
   Keep your `play` record **Proxy OFF** (grey cloud), or Minecraft players can't connect.
3. **Rules → Origin Rules** → create a rule: *Hostname equals `store.oceaniamc.fun`* →
   **Destination port** = the store's panel port.
4. **SSL/TLS** → set mode to **Flexible**.

Open `https://store.oceaniamc.fun`. You should see the store.

## 6. Razorpay
- Webhook URL: `https://store.oceaniamc.fun/api/webhook` (event `payment.captured`).
- Make a test payment with test keys (UPI `success@razorpay`), check the item arrives in-game,
  then swap to live keys in `.env` and restart.

## Updating prices later
Edit `docs/store.json` (prices) or `commands.json` (commands) in the File Manager. Changes apply instantly (no restart needed).
Edits to `docs/index.html` also apply on page refresh.
