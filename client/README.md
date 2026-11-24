# StreamX web client

React 19 + Vite 8 single-page application for StreamX.

```powershell
npm install
npm run dev        # http://localhost:5173 (proxies /api and /media to :5000)
npm run build      # production bundle in dist/
npm run preview    # serve the production bundle locally
npm run lint       # oxlint
npm test           # Vitest + Testing Library
```

Configuration: `client/.env` (optional) — `VITE_API_URL` for a separately
hosted API. Leave it empty to use the dev proxy.

Documentation lives in the repository root: [`README.md`](../README.md) and
[`docs/`](../docs).
