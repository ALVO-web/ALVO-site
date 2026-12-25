const CATALOG = require("./catalog.json");
const COUNTRIES = ["Jordan", "Saudi Arabia", "Egypt", "Iraq", "United Arab Emirates", "Kuwait"];
const PREORDER_DISCOUNT = 0.2;
const PREORDER_MIN_PRICE = 40;
const OWNER_EMAIL = "alvogear@gmail.com";
// WhatsApp settings ship only inside the function bundle, never in the public repo,
// and a missing file must not break orders.
let wa = {};
try { wa = JSON.parse(require("fs").readFileSync(`${__dirname}/wa.json`, "utf8")); } catch {}
const json = (status, body) => ({ statusCode: status, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const clean = (v, max = 200) => String(v ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, max);
const money = (x) => x.toFixed(2) + " JOD";
const round2 = (x) => Math.round(x * 100) / 100;
const check = (name) => async (r) => {
  if (!r.ok) throw new Error(`${name} failed (${r.status}): ${(await r.text()).slice(0, 200)}`);
  return name;
};

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed" });
  let b;
  try { b = JSON.parse(event.body || "{}"); } catch { return json(400, { error: "Invalid request" }); }

  const o = { name: clean(b.name), email: clean(b.email), phone: clean(b.phone, 40), country: clean(b.country), city: clean(b.city), addr: clean(b.addr, 300), pay: clean(b.pay) };
  if (Object.values(o).some((v) => !v)) return json(400, { error: "Please fill in all fields" });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.email)) return json(400, { error: "Please enter a valid email" });
  if (!COUNTRIES.includes(o.country)) return json(400, { error: "We do not deliver to that country" });
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50) return json(400, { error: "Your cart is empty" });
  const pre = b.pre === true;

  // Prices come from the server catalog, never from the browser.
  let subtotal = 0;
  let eligible = 0;
  const lines = [];
  for (const it of b.items) {
    const q = Math.floor(Number(it.qty));
    if (!Object.prototype.hasOwnProperty.call(CATALOG, it.name) || !(q >= 1 && q <= 500)) return json(400, { error: "Invalid item in order" });
    subtotal += CATALOG[it.name] * q;
    if (CATALOG[it.name] >= PREORDER_MIN_PRICE) eligible += CATALOG[it.name] * q;
    lines.push(`${q} x ${it.name} (${money(CATALOG[it.name])} each)`);
  }
  subtotal = round2(subtotal);
  const discount = pre ? round2(eligible * PREORDER_DISCOUNT) : 0;
  const fee = o.country === "Jordan" ? (o.city === "Aqaba" ? 0 : 3) : 20;
  const total = round2(subtotal - discount + fee);
  const id = Date.now().toString(36).toUpperCase().slice(-5) + Math.random().toString(36).slice(2, 4).toUpperCase();
  const ready = pre ? new Date(Date.now() + 14 * 864e5).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Amman" }) : null;

  const text = [
    `${pre ? "NEW PREORDER" : "New order"} #${id}`,
    pre ? `READY AROUND: ${ready} (2 weeks). ${discount ? "20% preorder discount applied to items 40 JOD and above." : "No discount: no items priced 40 JOD or above."}` : "In stock: ships now.", "",
    `Name: ${o.name}`, `Email: ${o.email}`, `Phone: ${o.phone}`,
    `Delivery to: ${o.city}, ${o.country}`, `Address: ${o.addr}`, `Payment: ${o.pay}`, "",
    "Items:", ...lines, "",
    `Items total: ${money(subtotal)}`,
    ...(discount ? [`Preorder discount (20%): -${money(discount)}`] : []),
    `Delivery: ${fee === 0 ? "Free" : money(fee)}`, `TOTAL: ${money(total)}`,
  ].join("\n");

  const e = process.env;
  const tasks = [];
  if (e.RESEND_API_KEY) {
    const send = (to) => fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${e.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: e.FROM_EMAIL || "ALVO Orders <onboarding@resend.dev>", to: [to], reply_to: o.email, subject: `${pre ? "PREORDER" : "New order"} #${id} - ${money(total)}`, text }),
    }).then(check("email"));
    // Resend's testing sender only accepts the Resend account's own address, so
    // fall back to OWNER_EMAIL until a domain is verified for the shop address.
    tasks.push(send(OWNER_EMAIL).catch((err) => {
      if (!e.OWNER_EMAIL || e.OWNER_EMAIL === OWNER_EMAIL) throw err;
      console.error(err.message);
      return send(e.OWNER_EMAIL);
    }));
  }
  if (e.TWILIO_ACCOUNT_SID && e.TWILIO_AUTH_TOKEN && e.TWILIO_WHATSAPP_FROM) {
    tasks.push(fetch(`https://api.twilio.com/2010-04-01/Accounts/${e.TWILIO_ACCOUNT_SID}/Messages.json`, {
      method: "POST",
      headers: { Authorization: "Basic " + Buffer.from(`${e.TWILIO_ACCOUNT_SID}:${e.TWILIO_AUTH_TOKEN}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ From: `whatsapp:${e.TWILIO_WHATSAPP_FROM}`, To: `whatsapp:${e.OWNER_WHATSAPP || "+962797137448"}`, Body: text }),
    }).then(check("whatsapp")));
  }

  if (wa.idInstance && wa.token && wa.phone) {
    const msg = [
      `${pre ? "New preorder" : "New order"} #${id}`,
      `${o.name} (${o.phone})`,
      `${o.city}, ${o.country}`,
      o.addr,
      o.pay,
      ...lines,
      `TOTAL ${money(total)}`,
    ].join("\n").slice(0, 900);
    tasks.push(fetch(`https://api.green-api.com/waInstance${wa.idInstance}/sendMessage/${wa.token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chatId: `${wa.phone}@c.us`, message: msg }),
    }).then(check("whatsapp")));
  }

  const results = await Promise.allSettled(tasks);
  results.filter((r) => r.status === "rejected").forEach((r) => console.error(r.reason.message));
  if (!results.some((r) => r.status === "fulfilled")) return json(502, { error: "We could not deliver your order" });
  return json(200, { ok: true, id, pre, ready, lines, subtotal, discount, fee, total });
};
