# 🌀 Vortex — Music Discovery & Downloader

A production-ready music discovery web app with legal YouTube streaming, local downloads via yt-dlp, weekly-cached Kenya concerts, and a zero-flicker dark/light theme.

---

## ✨ Features

| Feature | Details |
|---|---|
| **Explore** | Genre cards (Afrobeats, Hip-Hop, Reggae, R&B, Gospel, Gengetone, Bongo…) that expand on click and load real YouTube results |
| **Search** | Live debounced YouTube search powered by yt-dlp — no API key required |
| **YouTube IFrame Streaming** | Click any card to open a full-screen YouTube embed — 100% legal |
| **Downloads** | Paste a YouTube URL → pick format/quality → file downloads directly to your device |
| **Concerts** | Kenya concert listings (Ticketsasa, Kenyabuzz, Mookh) — scraped weekly, cached in Supabase |
| **Library** | Save songs to your personal library, synced across devices via Supabase |
| **Playlists** | Create and manage playlists saved to Supabase |
| **History** | Full download history with pagination |
| **Zero-flicker theme** | Dark/light theme applied before React hydration — no flash |

---

## 🚀 Quick Start

### Prerequisites

- **Node.js** ≥ 18
- **yt-dlp** installed and in PATH  
  ```powershell
  winget install yt-dlp.yt-dlp
  ```

### 1 — Install dependencies

```powershell
npm install
```

### 2 — Configure environment

```powershell
copy .env.example .env
# Edit .env and fill in your Supabase keys (already set for this project)
```

### 3 — Apply database schema

In Supabase Dashboard → SQL Editor, run:

```sql
-- paste the full contents of schema.sql
```

This creates: `concerts`, `downloads`, `playlists`, `playlist_songs`, `saved_songs` tables with RLS policies.

### 4 — Start the dev server

```powershell
npm run dev
```

Opens:
- **Frontend** → http://localhost:5173
- **API server** → http://localhost:3001

---

## 📡 API Reference

| Endpoint | Method | Description |
|---|---|---|
| `/api/health` | GET | Server status + yt-dlp version |
| `/api/youtube/search?q=&n=` | GET | Search YouTube (yt-dlp, cached 15 min) |
| `/api/youtube/trending?genre=&n=` | GET | Genre/trending feed |
| `/api/concerts` | GET | Cached Kenya concerts from Supabase |
| `/api/concerts/refresh` | POST | Manual scrape trigger (requires `x-scrape-secret` header) |
| `/api/info?url=` | GET | yt-dlp media info + available formats |
| `/api/download` | POST | Start a download job → returns `jobId` |
| `/api/download/status/:jobId` | GET | SSE progress stream |
| `/api/download/file/:jobId` | GET | Download the completed file |
| `/api/download/history` | GET | User's download history (auth required) |
| `/api/stream?url=&type=` | GET | Audio/video stream proxy |
| `/api/playlist?url=` | GET | Fetch YouTube playlist contents |
| `/api/auth/signup` | POST | Create account |
| `/api/auth/login` | POST | Sign in |
| `/api/auth/me` | GET | Current user profile |

---

## 🎵 Streaming Architecture

- **YouTube IFrame API** — used for all video playback in Explore and Library
- **yt-dlp stream proxy** — used for background audio playback in the persistent Player bar
- No YouTube media is stored on the server — all streams go directly to the client

---

## 🗓️ Concert Scraper

The server runs a **weekly cron job** (every Monday at 03:00 AM) that:

1. Scrapes Ticketsasa, Kenyabuzz, and Mookh for Kenya music events
2. Upserts results into the `concerts` Supabase table
3. Deduplicates on `(title, source)`

The `/api/concerts` endpoint **only reads cached data** — it never scrapes on request.

To trigger a manual scrape:

```powershell
curl -X POST http://localhost:3001/api/concerts/refresh `
  -H "x-scrape-secret: vortex-scrape"
```

---

## 🎨 Theme System

- Default: **light**
- Detects `prefers-color-scheme: dark` automatically
- Applied via a synchronous `<script>` in `<head>` before React hydration — **zero flicker**
- Persisted in `localStorage` under key `theme`
- Toggle button in the sidebar

---

## 📁 Project Structure

```
├── src/
│   ├── app/
│   │   ├── App.tsx              # Routes + providers
│   │   ├── components/
│   │   │   ├── Explore.tsx      # Genre cards + YouTube search + IFrame player
│   │   │   ├── Concerts.tsx     # Kenya concerts from Supabase
│   │   │   ├── Dashboard.tsx    # URL paste → download modal
│   │   │   ├── Library.tsx      # Saved songs (Supabase)
│   │   │   ├── Playlists.tsx    # Playlists (Supabase)
│   │   │   ├── History.tsx      # Download history
│   │   │   ├── QueueManager.tsx # Server queue status
│   │   │   ├── Player.tsx       # Persistent audio player bar
│   │   │   ├── DownloadModal.tsx# Format picker + SSE progress
│   │   │   ├── PlaylistModal.tsx# YouTube playlist import
│   │   │   ├── Sidebar.tsx      # Navigation + theme toggle
│   │   │   ├── AuthPage.tsx     # Sign in / Sign up
│   │   │   └── Settings.tsx     # App preferences
│   │   ├── context/
│   │   │   ├── AuthContext.tsx  # Supabase auth state
│   │   │   └── PlayerContext.tsx# Audio player state + keyboard shortcuts
│   │   └── lib/
│   │       └── supabase.ts      # Frontend Supabase client
│   ├── styles/
│   │   ├── index.css            # Global styles
│   │   ├── theme.css            # CSS variables (light + dark)
│   │   └── fonts.css            # Google Font imports
│   └── main.tsx
├── server/
│   ├── index.js                 # Express app + cron job
│   ├── routes/
│   │   ├── youtube.js           # /api/youtube (search + trending)
│   │   ├── concerts.js          # /api/concerts (read cache + manual refresh)
│   │   ├── download.js          # /api/download (yt-dlp + SSE + Supabase)
│   │   ├── info.js              # /api/info (format list)
│   │   ├── stream.js            # /api/stream (audio/video proxy)
│   │   ├── playlist.js          # /api/playlist (YouTube playlist info)
│   │   └── auth.js              # /api/auth (signup/login/me)
│   ├── lib/
│   │   ├── concerts-scraper.js  # Ticketsasa + Kenyabuzz + Mookh scrapers
│   │   ├── supabase.js          # Server Supabase clients (anon + admin)
│   │   └── queue.js             # Concurrent download queue
│   ├── middleware/
│   │   └── auth.js              # requireAuth / optionalAuth JWT middleware
│   └── utils/
│       ├── ytdlp.js             # yt-dlp spawn wrapper
│       └── logger.js            # Structured logger
├── schema.sql                   # Full Supabase database schema
├── index.html                   # Zero-flicker theme script
└── package.json
```

---

## 🚫 What this app does NOT do

- Store downloaded media on the server (files are streamed directly to the browser and deleted after 10 minutes)
- Simulate download progress
- Use mock data anywhere
- Block page render on API calls
- Store YouTube video or audio files