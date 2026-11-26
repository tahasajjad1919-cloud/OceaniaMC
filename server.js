// OceanicMC store backend: Razorpay (UPI, cards, netbanking) + automatic in-game delivery via RCON.
import "dotenv/config";
import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Razorpay from "razorpay";
import { Rcon } from "rcon-client";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.join(__dirname, "docs");
const STORE_FILE = path.join(SITE_DIR, "store.json");          // prices, perks, coupons (public)
const COMMANDS_FILE = path.join(__dirname, "commands.json");   // in-game delivery commands
const ORDERS_FILE = path.join(__dirname, "orders.json");
const env = process.env;
// Hosting panels (Pterodactyl etc.) hand out the port in SERVER_PORT.
const PORT = env.PORT || env.SERVER_PORT || 3000;
const { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, STORE_NAME = "OceanicMC Store" } = env;

if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
  console.warn("⚠  RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET missing in .env — checkout will not work.");
}
const razorpay = RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET
  ? new Razorpay({ key_id: RAZORPAY_KEY_ID, key_secret: RAZORPAY_KEY_SECRET }) : null;

const USERNAME_RE = /^[A-Za-z0-9_.]{3,16}$/;   // also blocks command injection into RCON
const MAX_QTY = { rank: 1, monthly: 12, key: 20 };

// RCON target per shop: RCON_<NAME>_HOST/PORT/PASSWORD, falling back to RCON_HOST/PORT/PASSWORD.
function rconFor(name) {
  const g = k => env[`RCON_${name}_${k}`] ?? env[`RCON_${k}`];
  return { host: g("HOST") || "127.0.0.1", port: Number(g("PORT") || 25575), password: g("PASSWORD") || "" };
}

// ---------- products & orders ----------
function loadProducts() {
  const raw = JSON.parse(fs.readFileSync(STORE_FILE, "utf8"));
  const cmds = JSON.parse(fs.readFileSync(COMMANDS_FILE, "utf8"));
  const byId = {};
  for (const shop of raw.shops) for (const cat of shop.categories) for (const it of cat.items) {
    if (byId[it.id]) throw new Error(`Duplicate product id "${it.id}" in store.json`);
    byId[it.id] = { ...it, type: it.type || "key", shop: shop.id, shopName: shop.name,
      rcon: cmds.shops?.[shop.id]?.rcon || "DEFAULT", commands: cmds.items?.[it.id] || [] };
  }
  return { raw, byId };
}
function findCoupon(raw, code) {
  if (!code) return null;
  return (raw.coupons || []).find(c => c.active !== false && c.code.toUpperCase() === String(code).trim().toUpperCase()) || null;
}
let orders = (() => { try { return JSON.parse(fs.readFileSync(ORDERS_FILE, "utf8")); } catch { return {}; } })();
function saveOrders() {
  fs.writeFileSync(ORDERS_FILE + ".tmp", JSON.stringify(orders, null, 2));
  fs.renameSync(ORDERS_FILE + ".tmp", ORDERS_FILE);
}

// ---------- delivery ----------
async function deliver(orderId) {
  const o = orders[orderId];
  if (!o || o.status === "delivered" || o.status === "delivering") return;
  o.status = "delivering"; saveOrders();
  const { byId } = loadProducts();
  const targets = [...new Set(o.items.filter(i => !i.delivered).map(i => byId[i.id]?.rcon || "DEFAULT"))];
  const errors = [];
  for (const target of targets) {
    let rcon;
    try {
      rcon = await Rcon.connect({ ...rconFor(target), timeout: 5000 });
      for (const it of o.items) {
        const p = byId[it.id];
        if (it.delivered || (p?.rcon || "DEFAULT") !== target) continue;
        for (const cmd of p?.commands || []) {
          const line = cmd.replaceAll("{player}", o.ign).replaceAll("{qty}", String(it.qty)).replaceAll("{days}", String(it.qty * 30));
          const res = await rcon.send(line);
          console.log(`[deliver ${orderId} @${target}] ${line} -> ${res.trim()}`);
        }
        it.delivered = true; saveOrders();
      }
    } catch (e) {
      errors.push(`${target}: ${e.message || e}`);
    } finally {
      rcon?.end().catch(() => {});
    }
  }
  if (errors.length) { o.status = "paid"; o.error = errors.join("; "); console.error(`[deliver ${orderId}] failed: ${o.error} (will retry)`); }
  else { o.status = "delivered"; o.deliveredAt = new Date().toISOString(); delete o.error; }
  saveOrders();
}
function markPaid(orderId, paymentId) {
  const o = orders[orderId];
  if (!o) return false;
  if (o.status === "created") { o.status = "paid"; o.paymentId = paymentId; o.paidAt = new Date().toISOString(); saveOrders(); }
  deliver(orderId);
  return true;
}
// Retry paid-but-undelivered orders (e.g. a Minecraft server was offline).
for (const o of Object.values(orders)) if (o.status === "delivering") o.status = "paid";
setInterval(() => { for (const [id, o] of Object.entries(orders)) if (o.status === "paid") deliver(id); }, 2 * 60 * 1000);

// ---------- app ----------
const app = express();

// Webhook needs the raw body for its signature, so it is registered before express.json().
app.post("/api/webhook", express.raw({ type: "application/json" }), (req, res) => {
  if (!RAZORPAY_WEBHOOK_SECRET) return res.status(500).send("webhook secret not set");
  const sig = req.get("x-razorpay-signature") || "";
  const expected = crypto.createHmac("sha256", RAZORPAY_WEBHOOK_SECRET).update(req.body).digest("hex");
  if (!safeEqual(sig, expected)) return res.status(400).send("bad signature");
  const event = JSON.parse(req.body.toString("utf8"));
  if (event.event === "payment.captured" || event.event === "order.paid") {
    const pay = event.payload.payment?.entity;
    const o = pay && orders[pay.order_id];
    if (o && pay.amount === o.amount && pay.currency === "INR") markPaid(pay.order_id, pay.id);
  }
  res.json({ ok: true });
});

app.use(express.json({ limit: "20kb" }));

// Public catalogue (commands and RCON targets are never sent to visitors)
app.get("/api/products", (_req, res) => {
  const { raw } = loadProducts();
  res.json({ shops: raw.shops });
});

app.get("/api/coupon/:code", (req, res) => {
  const c = findCoupon(loadProducts().raw, req.params.code);
  if (!c) return res.status(404).json({ error: "That code isn't valid." });
  res.json({ code: c.code.toUpperCase(), percent: c.percent });
});

// Recent purchases + monthly goal for the store sidebar
app.get("/api/stats", (_req, res) => {
  const { raw } = loadProducts();
  const paid = Object.values(orders).filter(o => o.status !== "created").sort((a, b) => (b.paidAt || "").localeCompare(a.paidAt || ""));
  const now = new Date(), monthKey = now.toISOString().slice(0, 7);
  const raised = paid.filter(o => (o.paidAt || "").startsWith(monthKey)).reduce((s, o) => s + o.amount / 100, 0);
  res.json({
    recent: raw.showRecentPurchases === false ? [] : paid.slice(0, 6).map(o => ({ ign: o.ign, item: o.items[0]?.name, more: o.items.length - 1, at: o.paidAt })),
    goal: raw.goal?.monthly ? { target: raw.goal.monthly, raised: Math.round(raised), label: raw.goal.label || "Monthly goal" } : null,
  });
});

app.post("/api/create-order", async (req, res) => {
  try {
    if (!razorpay) return res.status(503).json({ error: "Payments are not configured yet." });
    const { ign, items, coupon } = req.body || {};
    if (!USERNAME_RE.test(ign || "")) return res.status(400).json({ error: "Invalid Minecraft username." });
    if (!Array.isArray(items) || !items.length || items.length > 30) return res.status(400).json({ error: "Cart is empty." });

    const { raw, byId } = loadProducts();
    const clean = [];
    let subtotal = 0;   // rupees — always computed here, never trusted from the browser
    for (const it of items) {
      const p = byId[it?.id];
      let qty = Math.floor(Number(it?.qty));
      if (!p || !(qty >= 1) || clean.some(c => c.id === p.id)) return res.status(400).json({ error: "Invalid item in cart." });
      qty = Math.min(qty, MAX_QTY[p.type] || 1);
      clean.push({ id: p.id, name: p.name, shop: p.shopName, type: p.type, qty, price: p.price });
      subtotal += p.price * qty;
    }
    const c = findCoupon(raw, coupon);
    if (coupon && !c) return res.status(400).json({ error: "That coupon code isn't valid." });
    const discount = c ? Math.round(subtotal * c.percent / 100) : 0;   // whole rupees, same as the site shows
    const amount = Math.round((subtotal - discount) * 100);   // paise
    if (amount < 100) return res.status(400).json({ error: "Order total is too low." });

    const order = await razorpay.orders.create({
      amount, currency: "INR", receipt: `mc_${Date.now()}`,
      notes: { ign, coupon: c?.code || "", items: clean.map(i => `${i.shop} ${i.name} x${i.qty}`).join(", ").slice(0, 250) },
    });
    orders[order.id] = { ign, items: clean, subtotal, coupon: c?.code || null, amount, status: "created", createdAt: new Date().toISOString() };
    saveOrders();
    res.json({ keyId: RAZORPAY_KEY_ID, orderId: order.id, amount, currency: "INR", storeName: STORE_NAME });
  } catch (e) {
    console.error("create-order failed:", e?.error || e);
    res.status(500).json({ error: "Could not start payment. Please try again." });
  }
});

app.post("/api/verify", (req, res) => {
  const { razorpay_order_id: oid, razorpay_payment_id: pid, razorpay_signature: sig } = req.body || {};
  if (!oid || !pid || !sig) return res.status(400).json({ error: "Missing payment details." });
  const expected = crypto.createHmac("sha256", RAZORPAY_KEY_SECRET || "").update(`${oid}|${pid}`).digest("hex");
  if (!safeEqual(sig, expected)) return res.status(400).json({ error: "Payment could not be verified." });
  if (!markPaid(oid, pid)) return res.status(404).json({ error: "Order not found." });
  res.json({ ok: true, orderId: oid });
});

app.get("/api/order/:id", (req, res) => {
  const o = orders[req.params.id];
  if (!o) return res.status(404).json({ error: "Not found" });
  res.json({ status: o.status, ign: o.ign, items: o.items.map(i => ({ name: i.name, qty: i.qty, shop: i.shop })) });
});

app.use(express.static(SITE_DIR));

function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

app.listen(PORT, () => console.log(`Store running on http://localhost:${PORT}`));
