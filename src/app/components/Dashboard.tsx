import { useState, useRef, useEffect } from "react";
import { useSearchParams } from "react-router";
import { Link2, AlertCircle, Download, Pause, X, Music, Video, Loader2, ArrowRight } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import DownloadModal from "./DownloadModal";
import PlaylistModal from "./PlaylistModal";

interface DownloadItem {
  id: string; title: string; thumbnail: string;
  format: string; progress: number;
  status: "downloading" | "paused" | "completed";
}

const YT_PATTERN   = /^https?:\/\/(www\.)?(youtube\.com|youtu\.be|music\.youtube\.com)\//i;
const LIST_PATTERN = /[?&]list=|\/playlist\?list=/i;

export default function Dashboard() {
  const [searchParams] = useSearchParams();
  const [url,               setUrl]               = useState("");
  const [urlError,          setUrlError]           = useState<string | null>(null);
  const [modalOpen,         setModalOpen]          = useState(false);
  const [playlistModalOpen, setPlaylistModalOpen]  = useState(false);
  const [activeUrl,         setActiveUrl]          = useState("");
  const [downloads,         setDownloads]          = useState<DownloadItem[]>([]);
  const [fetching,          setFetching]           = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const didPreFill = useRef(false);

  // Auto-fill URL from ?url= query param (e.g., from Player's "Download instead")
  useEffect(() => {
    if (didPreFill.current) return;
    const fromParam = searchParams.get("url");
    if (fromParam && YT_PATTERN.test(fromParam)) {
      didPreFill.current = true;
      setUrl(fromParam);
      // Small delay so the input renders before we open the modal
      setTimeout(() => openModal(fromParam), 300);
    }
  }, [searchParams]); // eslint-disable-line

  const openModal = (raw: string) => {
    const u = raw.trim();
    if (!u) return;
    if (!YT_PATTERN.test(u)) {
      setUrlError("Paste a valid YouTube or YouTube Music link");
      return;
    }
    setUrlError(null);
    setActiveUrl(u);
    if (LIST_PATTERN.test(u)) { setPlaylistModalOpen(true); setModalOpen(false); }
    else                       { setModalOpen(true);         setPlaylistModalOpen(false); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) { inputRef.current?.focus(); return; }
    setFetching(true);
    await new Promise((r) => setTimeout(r, 80));
    openModal(url);
    setFetching(false);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const pasted = e.clipboardData.getData("text").trim();
    if (!pasted) return;
    setUrl(pasted);
    setTimeout(() => openModal(pasted), 0);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setUrl(val);
    if (urlError && val === "") setUrlError(null);
  };

  const togglePause = (id: string) =>
    setDownloads((prev) => prev.map((item) =>
      item.id === id ? { ...item, status: item.status === "downloading" ? "paused" : "downloading" } : item
    ));

  const removeDownload = (id: string) => {
    setDownloads((prev) => prev.filter((item) => item.id !== id));
    toast.success("Removed from queue");
  };

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden">
      {/* ── URL Bar ── */}
      <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="p-6">
          <h1 className="font-[family-name:var(--font-display)] mb-4">Download</h1>
          <form onSubmit={handleSubmit} className="max-w-3xl">
            <div className="flex gap-3">
              <div className="relative flex-1">
                <Link2 className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground pointer-events-none" />
                <input
                  ref={inputRef}
                  id="url-input"
                  type="url"
                  value={url}
                  onChange={handleChange}
                  onPaste={handlePaste}
                  placeholder="Paste a YouTube URL (auto-opens) or press Fetch →"
                  className="w-full pl-12 pr-4 py-3.5 bg-input border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
              <button type="submit" disabled={fetching}
                className="px-5 py-3.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-sm font-medium flex items-center gap-2 disabled:opacity-70 shrink-0 hover:scale-[1.02] active:scale-[0.98]">
                {fetching
                  ? <><Loader2 className="w-4 h-4 animate-spin" /> Fetching…</>
                  : <><ArrowRight className="w-4 h-4" /> Fetch</>}
              </button>
            </div>

            {/* Indeterminate progress bar while fetching */}
            <AnimatePresence>
              {fetching && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="mt-2 h-1 bg-muted rounded-full overflow-hidden">
                  <motion.div className="h-full bg-primary/70 rounded-full w-1/3"
                    animate={{ x: ["0%", "250%"] }} transition={{ duration: 1, repeat: Infinity, ease: "easeInOut" }} />
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {urlError && (
                <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className="flex items-center gap-1.5 mt-2 text-sm text-destructive" role="alert">
                  <AlertCircle className="w-4 h-4 shrink-0" /> {urlError}
                </motion.p>
              )}
            </AnimatePresence>
          </form>
          <p className="text-xs text-muted-foreground mt-3">
            Paste a YouTube URL — playlists open the playlist manager automatically. Or browse{" "}
            <a href="/explore" className="text-primary hover:underline">Explore</a> to discover music.
          </p>
        </div>
      </header>

      {/* Modals */}
      <DownloadModal url={activeUrl} isOpen={modalOpen}         onClose={() => setModalOpen(false)} />
      <PlaylistModal url={activeUrl} isOpen={playlistModalOpen} onClose={() => setPlaylistModalOpen(false)} />

      {/* Main content */}
      <main className="flex-1 overflow-y-auto p-6">
        {downloads.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-20">
            <div className="w-20 h-20 rounded-3xl bg-primary/10 flex items-center justify-center mb-6">
              <Download className="w-10 h-10 text-primary" />
            </div>
            <h2 className="font-[family-name:var(--font-display)] text-2xl mb-3">Ready to download</h2>
            <p className="text-muted-foreground max-w-sm text-sm">
              Paste a YouTube or YouTube Music URL above. Single videos open the format picker — playlists open the playlist manager.
            </p>
          </div>
        ) : (
          <section>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-[family-name:var(--font-display)]">Active Downloads</h2>
              <span className="text-sm text-muted-foreground">{downloads.length} item{downloads.length !== 1 ? "s" : ""}</span>
            </div>
            <div className="space-y-3">
              <AnimatePresence mode="popLayout">
                {downloads.map((item) => (
                  <motion.div key={item.id} layout initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -100 }}
                    className="bg-card border border-border rounded-xl p-4 hover:border-primary/50 transition-all">
                    <div className="flex items-center gap-4">
                      <img src={item.thumbnail} alt={item.title} className="w-24 h-16 object-cover rounded-lg bg-muted" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="truncate text-sm">{item.title}</h3>
                          <span className="px-2 py-0.5 bg-primary/10 text-primary text-xs rounded-full whitespace-nowrap shrink-0">{item.format}</span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
                          {item.format === "MP3" || item.format === "M4A" ? <Music className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
                          <span className="capitalize">{item.status}</span>
                        </div>
                        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                          <motion.div className="h-full bg-gradient-to-r from-primary to-primary/80 rounded-full"
                            animate={{ width: `${item.progress}%` }} transition={{ duration: 0.3 }} />
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button onClick={() => togglePause(item.id)} className="p-2 hover:bg-muted rounded-lg">
                          {item.status === "downloading" ? <Pause className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                        </button>
                        <button onClick={() => removeDownload(item.id)} className="p-2 hover:bg-destructive/10 text-destructive rounded-lg">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
