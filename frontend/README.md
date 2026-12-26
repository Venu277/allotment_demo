# DineYatra Frontend (`frontend/`)

**Live Demo:** https://venu277.github.io/allotment_demo/

Kitchen-aware table seating intelligence SPA built with **React 19, Vite, TypeScript, Tailwind CSS v4, Framer Motion, OGL (WebGL/GLSL), Recharts**, and **React Bits**–inspired UI primitives.

## Quick Start

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The app auto-detects the FastAPI backend (`VITE_API_URL`, default `http://localhost:8000`). When the backend is offline, it seamlessly runs in zero-setup **Demo Sim** mode with the full closed loop active.

## Routes

| Route | Purpose |
|---|---|
| `/` | 3D GLSL spatial landing dashboard, features showcase, Try Now launchpad, footer & light/dark toggle |
| `/host` | Live SVG floor map (`T1`–`T10`), 2+2 adjacent merge visuals, waiting queue, Sync Gate #1 verifier, CP-SAT replan |
| `/kds` | Station-aware ticket board (`NEW` → `COOKING` → `READY` → `SERVED`) with station filter pills |
| `/guest` | Mobile-first QR menu, live ETA range, waiter call, one-tap WiFi copy, `Spice Tap` mini-game (auto-pauses on `ticket.ready`), scannable QR modal, policy-compliant rating screen |
| `/owner` | Kitchen load gauge, manager alert feed, interactive SimPy Rush benchmark comparing `First-Fit` vs `DineYatra` (*simulated data*) |

## Build & Typecheck

```bash
npm run typecheck
npm run build
```

## Deploy to GitHub Pages (Auto-Deploys for All Contributors)

The repository deploys `frontend/dist` automatically via [`.github/workflows/pages.yml`](../.github/workflows/pages.yml) on every push to `main` touching `frontend/`:

- **Live URL:** `https://venu277.github.io/allotment_demo/`
- Builds with `VITE_BASE=/allotment_demo/`, `basename={import.meta.env.BASE_URL}` on `BrowserRouter`, and `dist/404.html` SPA fallback so `/host`, `/kds`, `/guest`, `/owner`, and `/intro` all work seamlessly.
- In GitHub repo **Settings → Pages → Source**, select **GitHub Actions**.

## 3-Minute Demo Checklist

1. Land on `/` — showcase the 3D GLSL hero and toggle dark/light mode.
2. Open `/guest` (or scan the QR modal on a phone) and place a multi-station order.
3. Switch to `/kds` — tickets appear split across `Grill`, `Curry`, `Fryer`, and `Drinks`.
4. Open `/host` — load gauge rises; seat **Kiran Party (size 4)** to watch `T3 + T4` merge (`2+2`).
5. Click `Mark Ready` on `/kds` — `/guest` receives `ticket.ready` and auto-pauses `Spice Tap`.
6. Click `Rush` on `/host` (jumps to `/owner?autorush=1`) — compare `First-Fit` vs `DineYatra` charts (*clearly labeled simulated data*).

## Policy & Data Honesty

- **Reviews:** The public Google Review link is **always** shown equally to every guest (1–5★). Ratings of 1–3★ additionally alert the floor manager.
- **Simulated Data:** Rush benchmark charts and no-show risk scores are explicitly labeled as simulated data (not measured venue results).
