# ALVO website with automatic order alerts

When a customer presses "Place order", the order (details, items, price, delivery, payment method,
and preorder info) is emailed to you and sent to your WhatsApp automatically, and the customer sees
an animated confirmation page. Prices, the 20% preorder discount and delivery fees are recalculated
on the server, so customers cannot change them.

## Files
- index.html: the website (photos are embedded)
- netlify/functions/order.js: receives orders, sends the email and WhatsApp message
- netlify/functions/catalog.json: product prices used by the server (must match index.html)
- netlify.toml: Netlify settings

## Set up (about 30 minutes)
1. Email (Resend): create a free account at resend.com and make an API key. Until you verify a domain, Resend only sends to your own account email, which is what you need.
2. WhatsApp (Twilio): create a Twilio account, open Messaging > Try it out > Send a WhatsApp message, and join the sandbox from your phone (0797 137 448) by sending the join code shown.
3. Hosting (Netlify): put this folder in a GitHub repository, then in Netlify choose Add new site > Import from Git. Drag and drop does not run the order function.
4. In Netlify, open Site configuration > Environment variables and add every value from .env.example.
5. Deploy, place a test order, and check your inbox and WhatsApp.

## Good to know
- `OWNER_EMAIL` is also the public contact address shown on the site, so Netlify skips only that key during secrets scanning. Keep private credentials out of the site files.
- Preview the confirmation page any time at your-site-address/#order-demo (sample data).
- Email is the dependable channel. WhatsApp has rules: the sandbox only messages numbers that joined it, and the join lasts 72 hours before you must re-join. For permanent WhatsApp alerts, register a WhatsApp sender in Twilio and get a message template approved, then change the function to send the template.
- If one service fails the other still delivers. If both fail, the customer is offered a WhatsApp link so no order is lost.
- When you change a product or price in index.html, update catalog.json with the same name and price.
- Payments are not online. Customers choose cash on delivery or CliQ/bank transfer, and it shows in your alert.
