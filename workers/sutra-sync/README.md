# SUTRA Sync Worker (Cloudflare Workers + D1 — $0/mo, No Credit Card)

A lightweight, zero-knowledge end-to-end encrypted sync server for **SUTRA** that runs on **Cloudflare's Free Tier** (**$0/month**, no credit card required, 5 GB SQLite D1 storage, 100,000 requests/day, always awake).

## Deploy in 3 Minutes (Free Forever)

1. **Create a free Cloudflare account** (no credit card needed): <https://dash.cloudflare.com/sign-up>
2. **Install dependencies & log in:**
   ```bash
   cd workers/sutra-sync
   npm install
   npx wrangler login
   ```
3. **Create the free D1 database:**
   ```bash
   npx wrangler d1 create sutra-sync-db
   ```
   Copy the `database_id` printed in your terminal and paste it into [`wrangler.toml`](wrangler.toml).
4. **Apply the database schema:**
   ```bash
   npm run db:migrate:remote
   ```
5. **Deploy live:**
   ```bash
   npm run deploy
   ```

Wrangler will print your live HTTPS URL (for example `https://sutra-sync.<your-subdomain>.workers.dev`).

Paste that URL into **雲 Sync → Server URL** inside SUTRA Desktop or Android — or set it as the default URL in the app so your friends don't even have to type it!

## Verify Locally

```bash
npm run typecheck
npm test
```
