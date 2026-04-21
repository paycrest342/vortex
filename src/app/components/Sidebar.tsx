import { Link, useLocation, useNavigate } from "react-router";
import { Home, ListVideo, Library, History, Settings, Moon, Sun, ListMusic, Compass, CalendarDays } from "lucide-react";
import { useTheme } from "next-themes";
import { motion } from "motion/react";

export default function Sidebar() {
  const location  = useLocation();
  const navigate  = useNavigate();
  const { resolvedTheme, setTheme } = useTheme();

  const navItems = [
    { icon: Home,          label: "Home",     path: "/dashboard" },
    { icon: Compass,       label: "Explore",  path: "/explore" },
    { icon: CalendarDays,  label: "Events",   path: "/events" },
    { icon: ListVideo,     label: "Queue",    path: "/queue" },
    { icon: Library,       label: "Library",  path: "/library" },
    { icon: ListMusic,     label: "Playlists",path: "/playlists" },
    { icon: History,       label: "History",  path: "/history" },
    { icon: Settings,      label: "Settings", path: "/settings" },
  ];

  return (
    <aside className="w-64 h-screen bg-sidebar border-r border-sidebar-border flex flex-col p-4 shrink-0">
      {/* Clickable logo → home */}
      <button
        onClick={() => navigate("/dashboard")}
        className="mb-8 flex items-center gap-3 px-2 hover:opacity-80 transition-opacity text-left"
        title="Go to Home"
      >
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-primary/80 flex items-center justify-center shrink-0">
          <svg viewBox="0 0 24 24" className="w-5 h-5 text-white" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
          </svg>
        </div>
        <h2 className="font-[family-name:var(--font-display)]">Vortex</h2>
      </button>

      {/* Navigation */}
      <nav className="flex-1 space-y-1">
        {navItems.map((item) => {
          const isActive = location.pathname.startsWith(item.path);
          const Icon = item.icon;
          return (
            <Link key={item.path} to={item.path} className="relative block">
              {isActive && (
                <motion.div
                  layoutId="sidebar-active"
                  className="absolute inset-0 bg-sidebar-accent rounded-xl"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                />
              )}
              <div className={`relative flex items-center gap-3 px-4 py-3 rounded-xl ${
                isActive
                  ? "text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent/50"
              }`}>
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-sm">{item.label}</span>
              </div>
            </Link>
          );
        })}
      </nav>

      {/* Theme toggle */}
      <button
        id="theme-toggle"
        onClick={() => {
          const next = resolvedTheme === "dark" ? "light" : "dark";
          setTheme(next);
          try { localStorage.setItem("theme", next); } catch (_) {}
        }}
        className="flex items-center gap-3 px-4 py-3 rounded-xl text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent/50"
      >
        {resolvedTheme === "dark" ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        <span className="text-sm">{resolvedTheme === "dark" ? "Light" : "Dark"} Mode</span>
      </button>

      <p className="px-2 pt-3 pb-1 text-[10px] leading-relaxed text-sidebar-foreground/30 border-t border-sidebar-border mt-2">
        This app uses publicly available streams. We do not host or store any media.
      </p>
    </aside>
  );
}
