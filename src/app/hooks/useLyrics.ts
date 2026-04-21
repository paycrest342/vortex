/**
 * useLyrics.ts — fetches lyrics from lyrics.ovh (free, no API key)
 * Falls back to "Lyrics not available" on any error.
 */
import { useState, useEffect } from "react";

export type LyricsState = "idle" | "loading" | "found" | "not_found";

export function useLyrics(artist: string | null, title: string | null) {
  const [lyrics, setLyrics]   = useState<string | null>(null);
  const [status, setStatus]   = useState<LyricsState>("idle");

  useEffect(() => {
    if (!artist || !title) { setLyrics(null); setStatus("idle"); return; }

    // Clean strings — remove ft./feat./bracket extras
    const cleanArtist = artist.split(/ft\.|feat\.|,/i)[0].trim();
    const cleanTitle  = title
      .replace(/\(.*?\)/g, "")
      .replace(/\[.*?\]/g, "")
      .replace(/official.*video|lyrics|audio|hd|4k/gi, "")
      .trim();

    setStatus("loading");
    setLyrics(null);

    const url = `https://api.lyrics.ovh/v1/${encodeURIComponent(cleanArtist)}/${encodeURIComponent(cleanTitle)}`;

    fetch(url, { signal: AbortSignal.timeout(8000) })
      .then((r) => r.json())
      .then((d) => {
        if (d.lyrics && d.lyrics.trim()) {
          setLyrics(d.lyrics.trim());
          setStatus("found");
        } else {
          setStatus("not_found");
        }
      })
      .catch(() => setStatus("not_found"));
  }, [artist, title]);

  return { lyrics, status };
}
