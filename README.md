# vokala

## Legal AI search

The site is hosted on GitHub Pages, so the browser-only page cannot safely call a model with a private key. The legal search API is a separate Cloudflare Worker using the Workers AI binding.

### Deploy the Worker

1. Enable Workers AI for the Cloudflare account.
2. From the repository root, authenticate Wrangler and deploy:
   ```sh
   npx wrangler login
   npx wrangler deploy
   ```
3. Copy the deployed Worker URL and set it in `index.html` in the `legal-search-api-config` script:
   ```js
   window.VOKALA_LEGAL_SEARCH_API_URL = 'https://vokala-legal-search.<your-workers-subdomain>.workers.dev';
   ```
4. Commit and publish the updated GitHub Pages site. The Worker accepts the GitHub Pages origin configured in `wrangler.jsonc`; add any development origins to `ALLOWED_ORIGINS` there.

The Worker exposes `GET /api/health` and `POST /api/search` with a JSON body such as `{"query":"..."}`. It sends the query to Workers AI and returns an answer and a clear disclaimer. It does not retrieve or verify laws, judgments, or legal citations; do not treat its answers as sourced legal guidance.

The Worker endpoint is publicly reachable. CORS only controls browser access; it does not prevent direct API calls. Set Cloudflare rate limits and usage alerts before public use. Search queries are sent to Cloudflare Workers AI, so do not include client identities, case details, or other confidential information.

Run the Worker API tests with `node --test worker/index.test.mjs`.