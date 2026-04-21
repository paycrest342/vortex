import { BrowserRouter, Routes, Route, Navigate } from "react-router";
import { Toaster } from "sonner";
import { ThemeProvider } from "./components/ThemeProvider";
import { PlayerProvider } from "./context/PlayerContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import AuthPage     from "./components/AuthPage";
import Sidebar      from "./components/Sidebar";
import Dashboard    from "./components/Dashboard";
import Explore      from "./components/Explore";
import Events       from "./components/Events";
import QueueManager from "./components/QueueManager";
import Library      from "./components/Library";
import Playlists    from "./components/Playlists";
import History      from "./components/History";
import Settings     from "./components/Settings";
import Player       from "./components/Player";
import { Loader2 }  from "lucide-react";

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace />;
  return <>{children}</>;
}

function AppLayout() {
  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <Routes>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/explore"   element={<Explore />} />
        <Route path="/events"    element={<Events />} />
        <Route path="/queue"     element={<QueueManager />} />
        <Route path="/library"   element={<Library />} />
        <Route path="/playlists" element={<Playlists />} />
        <Route path="/history"   element={<History />} />
        <Route path="/settings"  element={<Settings />} />
        <Route path="*"          element={<Navigate to="/dashboard" replace />} />
      </Routes>
      <Player />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <PlayerProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/*" element={<RequireAuth><AppLayout /></RequireAuth>} />
            </Routes>
            <Toaster position="top-right" richColors closeButton />
          </BrowserRouter>
        </PlayerProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
