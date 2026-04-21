import { useState, useEffect } from "react";
import { Download, Bell, Shield, Save, Check, User, LogOut, Palette } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../context/AuthContext";

const STORAGE_KEY = "vortex-settings";

interface Prefs {
  defaultQuality:  string;
  defaultFormat:   string;
  notifyComplete:  boolean;
  notifyFailed:    boolean;
  saveHistory:     boolean;
  theme:           "dark" | "light" | "system";
}

const DEFAULTS: Prefs = {
  defaultQuality:  "best",
  defaultFormat:   "mp4",
  notifyComplete:  true,
  notifyFailed:    true,
  saveHistory:     true,
  theme:           "dark",
};

function load(): Prefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch { return DEFAULTS; }
}

function save(p: Prefs) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch" aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${checked ? "bg-primary" : "bg-muted-foreground/30"}`}
    >
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${checked ? "translate-x-5" : "translate-x-0"}`} />
    </button>
  );
}

export default function Settings() {
  const { user, signOut } = useAuth();
  const [prefs, setPrefs] = useState<Prefs>(load);
  const [saved, setSaved] = useState(false);

  // Apply theme setting
  useEffect(() => {
    const root = document.documentElement;
    if (prefs.theme === "dark")   root.setAttribute("data-theme", "dark");
    else if (prefs.theme === "light") root.setAttribute("data-theme", "light");
    else root.removeAttribute("data-theme");
  }, [prefs.theme]);

  const set = <K extends keyof Prefs>(key: K, val: Prefs[K]) =>
    setPrefs((p) => ({ ...p, [key]: val }));

  const handleSave = () => {
    save(prefs);
    setSaved(true);
    toast.success("Settings saved");
    setTimeout(() => setSaved(false), 2000);
  };

  const handleSignOut = async () => {
    await signOut();
    toast.success("Signed out");
  };

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden">
      <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-10 px-6 py-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-[family-name:var(--font-display)]">Settings</h1>
            <p className="text-sm text-muted-foreground mt-0.5">Customize your Vortex experience</p>
          </div>
          <button onClick={handleSave}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${
              saved ? "bg-green-500/15 text-green-500" : "bg-primary hover:bg-primary/90 text-primary-foreground"
            }`}>
            {saved ? <><Check className="w-4 h-4" /> Saved</> : <><Save className="w-4 h-4" /> Save Changes</>}
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-6">
        <div className="max-w-2xl space-y-5">

          {/* Account */}
          {user && (
            <section className="bg-card border border-border rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-5">
                <User className="w-5 h-5 text-primary" />
                <h2 className="font-[family-name:var(--font-display)]">Account</h2>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">{user.email}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Signed in via Supabase Auth</p>
                </div>
                <button onClick={handleSignOut}
                  className="flex items-center gap-2 px-3 py-2 bg-destructive/10 hover:bg-destructive/20 text-destructive rounded-xl text-sm">
                  <LogOut className="w-4 h-4" /> Sign Out
                </button>
              </div>
            </section>
          )}

          {/* Appearance */}
          <section className="bg-card border border-border rounded-2xl p-6">
            <div className="flex items-center gap-3 mb-5">
              <Palette className="w-5 h-5 text-primary" />
              <h2 className="font-[family-name:var(--font-display)]">Appearance</h2>
            </div>
            <div>
              <label className="block mb-2 text-sm font-medium">Theme</label>
              <div className="flex gap-2">
                {(["dark", "light", "system"] as const).map((t) => (
                  <button key={t} onClick={() => set("theme", t)}
                    className={`flex-1 py-2 text-sm rounded-xl border transition-all capitalize ${
                      prefs.theme === t
                        ? "border-primary bg-primary/10 text-primary font-medium"
                        : "border-border hover:border-primary/50 text-muted-foreground"
                    }`}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Download Settings */}
          <section className="bg-card border border-border rounded-2xl p-6">
            <div className="flex items-center gap-3 mb-5">
              <Download className="w-5 h-5 text-primary" />
              <h2 className="font-[family-name:var(--font-display)]">Downloads</h2>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block mb-2 text-sm font-medium">Preferred Quality</label>
                <select value={prefs.defaultQuality} onChange={(e) => set("defaultQuality", e.target.value)}
                  className="w-full px-4 py-2.5 bg-input border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm">
                  <option value="best">Best available</option>
                  <option value="2160p">4K (2160p)</option>
                  <option value="1080p">1080p</option>
                  <option value="720p">720p</option>
                  <option value="480p">480p</option>
                  <option value="audio">Audio only</option>
                </select>
              </div>
              <div>
                <label className="block mb-2 text-sm font-medium">Preferred Format</label>
                <select value={prefs.defaultFormat} onChange={(e) => set("defaultFormat", e.target.value)}
                  className="w-full px-4 py-2.5 bg-input border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm">
                  <option value="mp4">MP4 (video)</option>
                  <option value="webm">WEBM (video)</option>
                  <option value="mp3">MP3 (audio)</option>
                  <option value="m4a">M4A (audio)</option>
                </select>
              </div>
              <div className="flex items-center justify-between py-1">
                <div>
                  <p className="text-sm font-medium">Concurrent Downloads</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Server limit: 3 simultaneous downloads</p>
                </div>
                <span className="text-sm text-muted-foreground bg-muted px-3 py-1 rounded-lg font-mono">3</span>
              </div>
            </div>
          </section>

          {/* Notifications */}
          <section className="bg-card border border-border rounded-2xl p-6">
            <div className="flex items-center gap-3 mb-5">
              <Bell className="w-5 h-5 text-primary" />
              <h2 className="font-[family-name:var(--font-display)]">Notifications</h2>
            </div>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Download Complete</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Alert when a file finishes</p>
                </div>
                <Toggle checked={prefs.notifyComplete} onChange={(v) => set("notifyComplete", v)} />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Download Failed</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Alert when a download fails</p>
                </div>
                <Toggle checked={prefs.notifyFailed} onChange={(v) => set("notifyFailed", v)} />
              </div>
            </div>
          </section>

          {/* Privacy */}
          <section className="bg-card border border-border rounded-2xl p-6">
            <div className="flex items-center gap-3 mb-5">
              <Shield className="w-5 h-5 text-primary" />
              <h2 className="font-[family-name:var(--font-display)]">Privacy</h2>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Save Play & Download History</p>
                <p className="text-xs text-muted-foreground mt-0.5">Enables personalized recommendations</p>
              </div>
              <Toggle checked={prefs.saveHistory} onChange={(v) => set("saveHistory", v)} />
            </div>
          </section>

          {/* About */}
          <section className="bg-card border border-border rounded-2xl p-6">
            <h2 className="font-[family-name:var(--font-display)] mb-3">About Vortex</h2>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>Powered by <strong className="text-foreground">yt-dlp</strong> for media downloads and <strong className="text-foreground">Supabase</strong> for auth & storage.</p>
              <p>This app does not host or store any media content. Downloads happen locally on your machine.</p>
              <p className="text-xs mt-3 opacity-50">Vortex v1.0 · Built with React + Vite + Node.js</p>
            </div>
          </section>

        </div>
      </main>
    </div>
  );
}
