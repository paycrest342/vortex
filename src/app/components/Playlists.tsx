/**
 * Playlists.tsx
 * Full Supabase-backed playlist management.
 * playlists table: id, user_id, name, description, created_at
 * playlist_songs table: id, playlist_id, video_id, title, thumbnail, channel, duration_label, added_at
 */
import { useState, useEffect, useCallback } from "react";
import { Plus, Music, Trash2, Play, Loader2, ListMusic, RefreshCw } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";

interface Playlist {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  song_count?: number;
}

export default function Playlists() {
  const { user } = useAuth();
  const [playlists,       setPlaylists]       = useState<Playlist[]>([]);
  const [loading,         setLoading]         = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating,        setCreating]        = useState(false);
  const [newName,         setNewName]         = useState("");
  const [newDesc,         setNewDesc]         = useState("");

  // ── Fetch playlists ──────────────────────────────────────────────────────────
  const fetchPlaylists = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("playlists")
        .select("id, name, description, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Fetch song counts separately to avoid aggregate syntax issues
      const counts: Record<string, number> = {};
      if (data && data.length > 0) {
        const ids = data.map((p: any) => p.id);
        const { data: songData } = await supabase
          .from("playlist_songs")
          .select("playlist_id")
          .in("playlist_id", ids);

        (songData ?? []).forEach((row: any) => {
          counts[row.playlist_id] = (counts[row.playlist_id] ?? 0) + 1;
        });
      }

      const mapped: Playlist[] = (data ?? []).map((p: any) => ({
        id:          p.id,
        name:        p.name,
        description: p.description,
        created_at:  p.created_at,
        song_count:  counts[p.id] ?? 0,
      }));
      setPlaylists(mapped);
    } catch (err: any) {
      toast.error("Failed to load playlists: " + err.message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { fetchPlaylists(); }, [fetchPlaylists]);

  // ── Create playlist ──────────────────────────────────────────────────────────
  const createPlaylist = async () => {
    if (!newName.trim()) { toast.error("Please enter a playlist name"); return; }
    if (!user) return;
    setCreating(true);
    try {
      const { error } = await supabase.from("playlists").insert({
        user_id:     user.id,
        name:        newName.trim(),
        description: newDesc.trim() || null,
      });
      if (error) throw error;
      toast.success("Playlist created");
      setNewName(""); setNewDesc(""); setShowCreateModal(false);
      fetchPlaylists();
    } catch (err: any) {
      toast.error("Failed to create playlist: " + err.message);
    } finally {
      setCreating(false);
    }
  };

  // ── Delete playlist ──────────────────────────────────────────────────────────
  const deletePlaylist = async (id: string) => {
    try {
      const { error } = await supabase.from("playlists").delete().eq("id", id);
      if (error) throw error;
      setPlaylists((prev) => prev.filter((p) => p.id !== id));
      toast.success("Playlist deleted");
    } catch (err: any) {
      toast.error("Failed to delete playlist: " + err.message);
    }
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString("en-KE", { month: "short", day: "numeric", year: "numeric" });

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden">
      <header className="border-b border-border bg-card/50 backdrop-blur-sm p-6">
        <div className="flex items-center justify-between mb-1">
          <h1 className="font-[family-name:var(--font-display)]">Playlists</h1>
          <div className="flex items-center gap-2">
            <button
              onClick={fetchPlaylists}
              disabled={loading}
              title="Refresh"
              className="p-2 hover:bg-muted rounded-lg transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg transition-all flex items-center gap-2 text-sm"
            >
              <Plus className="w-4 h-4" /> New Playlist
            </button>
          </div>
        </div>
        <p className="text-muted-foreground text-sm">
          {loading ? "Loading…" : `${playlists.length} playlist${playlists.length !== 1 ? "s" : ""}`}
        </p>
      </header>

      <main className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-border p-5 animate-pulse space-y-3 bg-card">
                <div className="w-10 h-10 rounded-xl bg-muted" />
                <div className="h-4 bg-muted rounded w-2/3" />
                <div className="h-3 bg-muted rounded w-1/2" />
              </div>
            ))}
          </div>
        ) : playlists.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
              <ListMusic className="w-8 h-8 text-muted-foreground" />
            </div>
            <h2 className="font-[family-name:var(--font-display)] mb-2">No playlists yet</h2>
            <p className="text-muted-foreground text-sm max-w-xs mb-6">
              Create a playlist to organise your saved songs across devices.
            </p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-sm font-medium transition-all hover:scale-[1.02]"
            >
              <Plus className="w-4 h-4" /> Create your first playlist
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            <AnimatePresence mode="popLayout">
              {playlists.map((playlist) => (
                <motion.div
                  key={playlist.id} layout
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="bg-card border border-border rounded-xl p-5 hover:border-primary/50 transition-all"
                >
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mb-4">
                    <Music className="w-5 h-5 text-primary" />
                  </div>
                  <h3 className="font-medium truncate mb-1">{playlist.name}</h3>
                  {playlist.description && (
                    <p className="text-sm text-muted-foreground line-clamp-2 mb-3">{playlist.description}</p>
                  )}
                  <p className="text-xs text-muted-foreground mb-4">
                    {playlist.song_count ?? 0} song{(playlist.song_count ?? 0) !== 1 ? "s" : ""} · {formatDate(playlist.created_at)}
                  </p>
                  <div className="flex gap-2">
                    <button
                      disabled={(playlist.song_count ?? 0) === 0}
                      className="flex-1 py-2 bg-primary/10 hover:bg-primary/20 disabled:opacity-40 disabled:cursor-not-allowed text-primary rounded-lg text-sm flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Play className="w-3.5 h-3.5" /> Play
                    </button>
                    <button
                      onClick={() => deletePlaylist(playlist.id)}
                      className="p-2 hover:bg-destructive/10 text-muted-foreground hover:text-destructive rounded-lg transition-colors"
                      title="Delete playlist"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </main>

      {/* ── Create Playlist Modal ── */}
      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setShowCreateModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-card border border-border rounded-2xl p-6 max-w-md w-full shadow-2xl"
            >
              <h2 className="font-[family-name:var(--font-display)] mb-4">New Playlist</h2>
              <div className="space-y-4 mb-6">
                <div>
                  <label htmlFor="playlist-name" className="block mb-1.5 text-sm font-medium">Name</label>
                  <input
                    id="playlist-name"
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && createPlaylist()}
                    placeholder="My Playlist"
                    autoFocus
                    className="w-full px-4 py-2.5 bg-input border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="playlist-desc" className="block mb-1.5 text-sm font-medium">
                    Description <span className="text-muted-foreground font-normal">(optional)</span>
                  </label>
                  <textarea
                    id="playlist-desc"
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="What's this playlist about?"
                    className="w-full px-4 py-2.5 bg-input border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none text-sm"
                    rows={3}
                  />
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => { setShowCreateModal(false); setNewName(""); setNewDesc(""); }}
                  className="flex-1 px-4 py-2.5 border border-border hover:bg-muted rounded-xl transition-all text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={createPlaylist}
                  disabled={creating}
                  className="flex-1 px-4 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl transition-all text-sm flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                  Create
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
