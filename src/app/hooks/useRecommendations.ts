/**
 * useRecommendations.ts
 *
 * Lightweight recommendation engine — NO machine learning.
 * Algorithm:
 *  1. Pull last 50 history entries + all saved_songs for the user
 *  2. Extract most frequent artists and keywords from titles
 *  3. Pick top 3 unique queries
 *  4. Fire YouTube searches for each → return merged, deduplicated results
 */

import { useState, useEffect, useRef } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";

export interface RecommendedVideo {
  videoId:       string;
  title:         string;
  channel:       string;
  thumbnail:     string;
  durationLabel: string;
  views:         number | null;
  url:           string;
  reason:        string; // e.g. "Because you like Burna Boy"
}

// ─── Simple tokenizer ─────────────────────────────────────────────────────────
const STOP = new Set([
  "the","a","an","and","or","of","in","on","at","to","for","is","it",
  "with","ft","feat","official","video","music","lyrics","audio","hd",
  "full","best","new","latest","remix","live","version","prod","by",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

function topN<T extends string>(arr: T[], n: number): T[] {
  const freq = new Map<T, number>();
  for (const x of arr) freq.set(x, (freq.get(x) ?? 0) + 1);
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k]) => k);
}

export function useRecommendations(limit = 18) {
  const { user }           = useAuth();
  const [recs, setRecs]    = useState<RecommendedVideo[]>([]);
  const [loading, setLoad] = useState(false);
  const [queries, setQ]    = useState<string[]>([]);
  const fetched            = useRef(false);

  useEffect(() => {
    if (!user || fetched.current) return;

    const run = async () => {
      setLoad(true);
      try {
        // 1. Fetch recent history
        const { data: hist } = await supabase
          .from("history")
          .select("title, channel, action")
          .eq("user_id", user.id)
          .order("played_at", { ascending: false })
          .limit(50);

        // 2. Fetch saved songs
        const { data: saved } = await supabase
          .from("saved_songs")
          .select("title, channel")
          .eq("user_id", user.id)
          .limit(50);

        const all = [...(hist ?? []), ...(saved ?? [])];
        if (all.length === 0) { setLoad(false); return; }

        // 3. Extract channels + keywords
        const channels: string[] = [];
        const keywords: string[] = [];

        for (const row of all) {
          if (row.channel) channels.push(row.channel.toLowerCase().trim());
          if (row.title)   keywords.push(...tokenize(row.title));
        }

        const topChannels = topN(channels, 4);
        const topKeywords = topN(keywords, 6);

        // 4. Build 3 unique search queries
        const candidateQueries: string[] = [
          ...topChannels.slice(0, 2),                          // e.g. "Burna Boy"
          topKeywords.slice(0, 3).join(" "),                   // e.g. "amapiano nairobi groove"
          topChannels.length > 2 ? topChannels[2] : topKeywords[3] ?? "", // fallback
        ].filter(Boolean).slice(0, 3);

        if (candidateQueries.length === 0) { setLoad(false); return; }
        setQ(candidateQueries);

        // 5. Fire parallel YouTube searches
        const perQuery = Math.ceil(limit / candidateQueries.length);
        const results = await Promise.allSettled(
          candidateQueries.map((q) =>
            fetch(`/api/youtube/search?q=${encodeURIComponent(q)}&n=${perQuery}`)
              .then((r) => r.json())
              .then((d) => ({ q, results: (d.results ?? []) as RecommendedVideo[] }))
          )
        );

        // 6. Merge + deduplicate
        const seen = new Set<string>();
        const merged: RecommendedVideo[] = [];

        for (const r of results) {
          if (r.status !== "fulfilled") continue;
          const { q, results: vids } = r.value;
          const reason = topChannels.includes(q.toLowerCase())
            ? `Because you like ${q}`
            : `Based on your listening`;
          for (const v of vids) {
            if (seen.has(v.videoId)) continue;
            seen.add(v.videoId);
            merged.push({ ...v, reason });
            if (merged.length >= limit) break;
          }
          if (merged.length >= limit) break;
        }

        fetched.current = true;
        setRecs(merged);
      } catch (e) {
        console.warn("[recommendations] failed:", e);
      } finally {
        setLoad(false);
      }
    };

    run();
  }, [user, limit]);

  return { recs, loading, queries };
}
