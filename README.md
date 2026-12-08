# OceaniaMC Store

Website + store for **OceaniaMC** (`play.oceaniamc.fun`) with two shops: **Lifesteal** and **Survival**.

**Live site:** https://tahasajjad1919-cloud.github.io/OceaniaMC/

## Files
| File | What it's for |
|---|---|
| `docs/index.html` | The website. Edit the `CONFIG` block at the top: `mode`, IP, Discord link, email, announcement bar, exchange rates |
| `docs/store.json` | Both shops: ranks, keys, **prices (INR)**, perks, colours, item pictures, coupon codes |
| `docs/logo.png` | Logo (a 512×512 version looks sharpest) |
| `commands.json` | The in-game command for each item (staff run these after a payment) |
| `server.js`, `.env.example`, `HOSTING.md` | Optional automatic mode (see below) |

Any change you push to the `main` branch shows up on the live site within a minute or two.

## How buying works (`mode: "discord"`, the current setting)
1. A player clicks **Buy now** on an item, or fills their cart and clicks **Buy on Discord**.
2. Their order (code like `OMC-6PS8Z`, username, items, total) is copied to their clipboard and they
   are sent to https://discord.gg/X9euzfxEtW.
3. They open a ticket, paste the order and pay the way your staff tell them.
4. Staff confirm the payment, then run the matching command from `commands.json`, e.g.
   - `lp user Steve parent add mace` (Lifesteal rank, permanent)
   - `lp user Steve parent addtemp immortal 60d accumulate` (Survival rank, 2 months = 60 days)
   - `crate key give Steve mythic 2`

Item types in `store.json`: `rank` = permanent, `monthly` = 1–12 months (30 days each), `key` = up to 20.

**Always check the payment amount before delivering.** Prices and coupons are worked out in the
player's browser, so the payment itself is the proof.

Other modes: `"upi"` shows a UPI QR code on the site (set `upiId` too); `"razorpay"` needs `server.js` (below).

## Turning on GitHub Pages (one time)
Repo **Settings → Pages → Build and deployment**: Source **Deploy from a branch**, Branch **main**,
folder **/docs** → Save. GitHub Pages is free only for **public** repositories.

## Optional: automatic mode (Razorpay + auto delivery)
`server.js` can take payments through Razorpay and give items in-game automatically via RCON.
It can't run on GitHub Pages. It needs a host that runs Node.js (see [HOSTING.md](HOSTING.md)).
To use it, set `mode: "razorpay"` in `docs/index.html`, then:
```
copy .env.example .env      (fill in Razorpay keys + RCON details)
npm install
npm start
```
