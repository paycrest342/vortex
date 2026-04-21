/**
 * useHistory.ts
 * Lightweight hook to record user actions (play / download) to Supabase history table.
 * Uses optimistic inserts — fire-and-forget, never blocks UI.
 */
import { useCallback } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";

export interface HistoryEntry {
  video_id:      string;
  title:         string;
  thumbnail?:    string;
  channel?:      string;
  duration_label?: string;
  action:        "play" | "download";
}

export function useHistory() {
  const { user } = useAuth();

  const record = useCallback(async (entry: HistoryEntry) => {
    if (!user) return;           // guest — skip
    // Fire-and-forget — never awaited by callers
    supabase.from("history").insert({
      user_id:       user.id,
      video_id:      entry.video_id,
      title:         entry.title,
      thumbnail:     entry.thumbnail ?? null,
      channel:       entry.channel ?? null,
      duration_label: entry.duration_label ?? null,
      action:        entry.action,
    }).then(({ error }) => {
      if (error) console.warn("[history] insert failed:", error.message);
    });
  }, [user]);

  return { record };
}
