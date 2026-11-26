# OceanicMC Store — setup

Two shops (**Lifesteal** and **Survival**) selling ranks and crate keys. Payments go through
Razorpay (UPI, cards, netbanking, wallets) and items are delivered in-game automatically over RCON.

## Files
| File | What to edit |
|---|---|
| `products.json` | Both shops, their ranks/keys, **prices (INR)**, perks, colours, coupon codes, monthly goal, and the in-game **commands** each item runs |
| `public/index.html` | The `CONFIG` block at the top: IP, Discord, email, announcement bar, exchange rates |
| `public/logo.png` | Your logo (a 512×512 version looks sharpest) |
| `.env` | Secret keys + RCON details (copy from `.env.example`). Never share this file |
| `orders.json` | Created automatically: every order and whether it was delivered |

## Item types (`products.json`)
- `"rank"`: one-time, permanent (Lifesteal ranks)
- `"monthly"`: player picks 1–12 months; `{days}` = months × 30 (Survival ranks).
  Default command: `lp user {player} parent addtemp slayer {days}d accumulate`.
  `accumulate` means buying again adds time on top.
- `"key"`: stack up to 20; `{qty}` = number of keys

Other placeholders: `{player}` = Minecraft username.

## 1. Razorpay
1. Sign up at razorpay.com and complete KYC (needed for live payments; test mode works straight away).
2. **Account & Settings → API Keys** → generate keys. Use `rzp_test_…` first.
3. **Webhooks** → add `https://YOUR-DOMAIN/api/webhook`, tick **payment.captured**, set a secret.
4. Keep **auto-capture** on (it is by default).

## 2. Minecraft servers
In each server's `server.properties`:
```
enable-rcon=true
rcon.port=25575
rcon.password=SOME_STRONG_PASSWORD
```
If Lifesteal and Survival are **separate servers**, give them different RCON ports and fill in
`RCON_LIFESTEAL_*` and `RCON_SURVIVAL_*` in `.env`. If they're the same server, just set `RCON_*`.

**Never open RCON ports to the internet.** Run the store on the same machine or network.

Test every command from `products.json` in your server console first, and change them to match
your plugins (LuckPerms + your crates plugin).

## 3. Run it
```
copy .env.example .env      (then fill it in)
npm install
npm start
```
Open http://localhost:3000. **To put it online, follow [HOSTING.md](HOSTING.md)** (Minecraft hosting
panel + free Cloudflare HTTPS at store.oceanicmc.fun).

## Test payment
With test keys, pay with UPI ID `success@razorpay` (or `failure@razorpay`).
The console log and `orders.json` should show `"status": "delivered"`.

## Store features
- Store → choose **Lifesteal** or **Survival** → Ranks / Crate Keys tabs
- Product pop-up with full perks and a quantity / months picker
- One cart for both shops, grouped by realm
- Coupon codes (set in `products.json`; the announcement bar code can be clicked to apply it)
- "Gift to a friend": buy for another username
- Recent supporters list + monthly goal bar (set `"showRecentPurchases": false` or `"goal": {"monthly": 0}` to hide)
- Live player count, copy-IP button, currency switcher (INR/USD/EUR/GBP, display only), help/FAQ page

## Security notes
- The browser only sends item IDs, quantities, username and coupon code. The **server** works out
  the price from `products.json`, so prices can't be changed in the browser.
- Commands, RCON details and coupon codes are never sent to visitors.
- Payment is confirmed by checking Razorpay's signature before anything is delivered.
- Usernames are limited to letters, numbers, `_` and `.` so they can't inject commands.
- If a server is offline, delivery retries every 2 minutes. Items already delivered aren't given twice.
