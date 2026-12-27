# Sutra sync worker for Cloudflare Workers and D1

This worker runs Sutra's zero-knowledge encrypted sync API on Cloudflare's free plan. It requires no credit card and provides 5 GB of D1 SQLite storage and 100,000 requests per day.

## Deploy on Cloudflare

1. Create a free Cloudflare account at <https://dash.cloudflare.com/sign-up>.
2. Install dependencies and sign in with Wrangler:
   ```bash
   cd workers/sutra-sync
   npm install
   npx wrangler login
   ```
3. Create the D1 database:
   ```bash
   npx wrangler d1 create sutra-sync-db
   ```
   Copy the returned `database_id` into [`wrangler.toml`](wrangler.toml).
4. Apply the SQL schema to the remote database:
   ```bash
   npm run db:migrate:remote
   ```
5. Deploy the worker:
   ```bash
   npm run deploy
   ```

Wrangler prints your HTTPS worker URL, such as `https://sutra-sync.<your-subdomain>.workers.dev`. Enter that URL in Sync inside Sutra desktop or Android.

## Verify locally

```bash
npm run typecheck
npm test
```
