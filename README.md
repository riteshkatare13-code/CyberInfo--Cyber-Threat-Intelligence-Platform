<<<<<<< HEAD
# CyberInfo — Security Operations Platform

A dark-themed, production-ready security operations dashboard for threat correlation, incident management, and AI-assisted remediation recommendations.

## What it does

CyberInfo gives SOC analysts a single place to:

- **Correlate live threat intelligence** — CISA KEV, CVE, Abuse.ch, and other feeds matched against MITRE ATT&CK tactics.
- **Manage security incidents** — create, triage, assign, update status, and track severity across the enterprise.
- **View AI remediation recommendations** — generated per incident based on severity, technique, and historical context.
- **Monitor notifications** — system alerts, feed sync issues, and new intelligence entries.
- **Configure settings** — profile, security, integrations, and appearance.

## Demo credentials

| Email | Password | Role |
|---|---|---|
| `diana.okonkwo@cyberinfo.io` | `CyberAdmin123` | SOC Lead |
| `priya.nair@cyberinfo.io` | `CyberAnalyst1` | Threat Analyst |
| `marcus.aldridge@cyberinfo.io` | `CyberAnalyst2` | Incident Responder |
| `tomas.herrera@cyberinfo.io` | `CyberAnalyst3` | Intel Analyst |

## Tech stack

- **TanStack Start** — full-stack React 19 framework with SSR/SSG and server functions.
- **TanStack Query** — data fetching, caching, and mutations.
- **TanStack Router** — type-safe file-based routing.
- **Tailwind CSS v4** — custom OKLCH cyber theme with glassmorphism utilities.
- **Lucide React** — iconography.
- **Zod** — runtime validation for server functions.

## Project structure

```
src/
  components/           # Reusable UI components (badges, modals, panels, shadcn/ui)
  data/                 # Seed data from the original CyberInfo project (incidents, CVEs, users)
  lib/                  # Types, data layer, server functions, and utilities
  routes/               # TanStack file-based routes
    login.tsx           # Authentication page
    _app.tsx            # Authenticated app shell with sidebar
    _app.threat-correlation.tsx
    _app.incidents.tsx
    _app.notifications.tsx
    _app.reports.tsx
    _app.settings.tsx
  styles.css            # Global theme tokens
```

## Development

```sh
bun install
bun run dev
```

Open the app at the local Vite URL (default `http://localhost:8080`).

## Build

```sh
bun run build
```

Generates a production-ready Cloudflare Worker bundle under `dist/`.

## Data model

The app seeds its in-memory store from the JSON files in `src/data/`. Server functions provide the backend API surface for reads, mutations, and search. In a production deployment, this data layer can be swapped for a real database (e.g., PostgreSQL via Supabase) without changing the route or component code.

## Key features implemented

- **Authentication** with demo users and session persistence via `localStorage`.
- **Responsive sidebar navigation** organized by Operations, Intelligence, and System sections.
- **Threat Correlation dashboard** with live feeds, filters, and correlation matches.
- **Incident Management dashboard** with stats cards, severity breakdown, filters, and sortable table.
- **Create Security Incident modal** with full metadata capture (severity, priority, MITRE tactic, source, confidentiality, IOCs, assignee).
- **Incident Detail side panel** with Overview, Timeline, and AI Recommendations tabs.
- **Status updates and reassignments** directly from the detail panel.
- **Notifications center** with unread/read states and mark-all-read.
- **Reports and Settings** pages for future extensibility.
=======
# 🛡️ CyberInfo

### 🔐 Turning Cyber Incidents into Actionable Threat Intelligence

✨ AI-Powered Analysis  
📚 Centralized Incident Repository  
🎯 MITRE ATT&CK Mapping  
🤖 NLP-Based Threat Extraction  
🔍 Similar Incident Correlation  
⚡ Intelligent Risk Scoring  
🛡️ Automated Mitigation Recommendations
>>>>>>> f81de34d4f13cbae039d1d75ed8426d6a31d9213
