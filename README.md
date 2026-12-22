# Hookflow frontend

Hookflow is a React dashboard for the Hookflow REST API. It provides account sign-in/registration, delivery metrics, webhook management, API-key management, event ingestion, an AI delivery assistant with streaming and saved conversations, delivery lookup by ID, DLQ replay, and system health.

## Run locally

1. Start the backend from `hookflowbackend` (its default port is `5000`).
2. Copy `.env.example` to `.env` if the API is not at its default local URL.
3. Install frontend dependencies with `npm install`, then start the app with `npm run dev`.

The backend must allow the frontend origin through its `FRONTEND_URL` setting in production. Authentication sends the access token in the `Authorization` header and keeps the rotating refresh token in the backend's httpOnly cookie. The AI assistant uses that same authenticated session: questions stream over Server-Sent Events, while saved conversation lists and message history load from the AI conversation endpoints. Voice input uses the browser's Web Speech API, requires microphone permission (and HTTPS outside localhost), and automatically sends after three seconds of silence. Choose Hindi/Hinglish (`hi-IN`) or English in the voice-language menu; recognition quality and mixed-language handling depend on the browser's speech service. Spoken replies are an optional browser text-to-speech setting. Event ingestion uses a separate `hf_live_…` API key as a bearer token; the webhook `whsec_…` secret is for signature verification, not API authorization. API-key values are shown once and held only in the current tab while using the event playground.

## Frontend delivery phases

1. **Workspace foundation (complete):** responsive app shell, login and registration, session restoration, delivery metrics, and webhook create/list/status/delete flows.
2. **Developer setup (complete):** API-key creation/revocation, one-time secret handling, and an event playground using the backend's idempotent ingestion endpoint.
3. **Operations (first pass complete):** delivery attempt/timeline lookup by ID, DLQ list/detail/replay, infrastructure/worker health, and an authenticated AI assistant with streaming responses and conversation history.
4. **Remaining UI coverage:** delivery search/listing (the backend currently exposes delivery details only when given an ID), webhook health and secret rotation, profile/security settings, admin-only audit screens, accessibility, and end-to-end coverage.
5. **Release:** production build and deployment as a static Vite site behind HTTPS; configure `VITE_API_BASE_URL` and the backend's matching `FRONTEND_URL`, then validate cookie/CORS behavior on the deployed origins.

## Build and checks

- `npm run lint` checks the frontend source.
- `npm run build` creates the production site in `dist/`.
- `npm run preview` serves the production build locally.

Deploy the contents of `dist/` to a static hosting provider such as a CDN-backed object store, Netlify, or Vercel. Set `VITE_API_BASE_URL` at build time to the deployed API base URL (for example, `https://api.example.com/api/v1`); serve the frontend over HTTPS and configure the backend CORS origin to the exact frontend origin. Because the refresh cookie is `SameSite=Lax`, use frontend/API hostnames under the same registrable domain (for example, `app.example.com` and `api.example.com`) unless the backend cookie and CSRF policy are deliberately changed for a cross-site deployment.
