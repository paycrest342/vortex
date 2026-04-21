import { createContext, useContext, useRef, useState, useCallback, useEffect, ReactNode } from "react";

export interface Track {
  url: string;
  title: string;
  channel: string;
  thumbnail: string;
  type: "audio" | "video";
  duration?: number;
}

interface PlayerState {
  queue: Track[];
  currentIndex: number;
  isPlaying: boolean;
  isVisible: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  streamError: string | null;
}

interface PlayerContextValue extends PlayerState {
  audioRef: React.RefObject<HTMLAudioElement | null>;
  autoPlay: boolean;
  playTrack: (track: Track, replaceQueue?: boolean) => void;
  enqueue: (track: Track) => void;
  enqueueAll: (tracks: Track[]) => void;
  clearQueue: () => void;
  togglePlay: () => void;
  seek: (seconds: number) => void;
  seekTo: (seconds: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  skipNext: () => void;
  skipPrev: () => void;
  dismissError: () => void;
  toggleAutoPlay: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.75);
  const [isMuted, setIsMuted] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [autoPlay, setAutoPlay] = useState(true);
  // Ref so onEnded closure always reads latest value
  const autoPlayRef = useRef(true);
  const toggleAutoPlay = useCallback(() => {
    setAutoPlay((prev) => { autoPlayRef.current = !prev; return !prev; });
  }, []);

  const currentTrack = queue[currentIndex] ?? null;

  // Sync audio element src when track changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    setStreamError(null);
    const streamUrl = `/api/stream?url=${encodeURIComponent(currentTrack.url)}&type=${currentTrack.type}`;
    audio.src = streamUrl;
    audio.load();
    if (isPlaying) audio.play().catch(() => {});
  }, [currentIndex, queue]); // eslint-disable-line react-hooks/exhaustive-deps

  // Audio element event listeners
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onDurationChange = () => setDuration(audio.duration || 0);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      if (!autoPlayRef.current) { setIsPlaying(false); return; }
      setCurrentIndex((prev) => {
        if (prev + 1 < queue.length) return prev + 1;
        setIsPlaying(false);
        return prev;
      });
    };
    const onError = () => {
      setIsPlaying(false);
      setStreamError("Stream unavailable — try downloading instead");
    };

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("durationchange", onDurationChange);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);

    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("durationchange", onDurationChange);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
    };
  }, [queue.length]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (!isVisible) return;

      const audio = audioRef.current;
      if (!audio) return;

      if (e.code === "Space") {
        e.preventDefault();
        audio.paused ? audio.play() : audio.pause();
      } else if (e.code === "KeyM") {
        audio.muted = !audio.muted;
        setIsMuted(audio.muted);
      } else if (e.code === "ArrowLeft") {
        audio.currentTime = Math.max(0, audio.currentTime - 10);
      } else if (e.code === "ArrowRight") {
        audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 10);
      } else if (e.code === "ArrowUp") {
        e.preventDefault();
        const v = Math.min(1, audio.volume + 0.1);
        audio.volume = v;
        setVolumeState(v);
      } else if (e.code === "ArrowDown") {
        e.preventDefault();
        const v = Math.max(0, audio.volume - 0.1);
        audio.volume = v;
        setVolumeState(v);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isVisible]);

  const playTrack = useCallback((track: Track, replaceQueue = true) => {
    if (replaceQueue) {
      setQueue([track]);
      setCurrentIndex(0);
    }
    setIsVisible(true);
    setStreamError(null);
    setTimeout(() => {
      const audio = audioRef.current;
      if (!audio) return;
      audio.play().catch(() => setStreamError("Stream unavailable — try downloading instead"));
    }, 100);
  }, []);

  const enqueue = useCallback((track: Track) => {
    setQueue((prev) => [...prev, track]);
    setIsVisible(true);
  }, []);

  const enqueueAll = useCallback((tracks: Track[]) => {
    setQueue((prev) => [...prev, ...tracks]);
    setIsVisible(true);
  }, []);

  const clearQueue = useCallback(() => {
    setQueue([]);
    setCurrentIndex(0);
    setIsPlaying(false);
    audioRef.current?.pause();
  }, []);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.paused ? audio.play() : audio.pause();
  }, []);

  const seek = useCallback((delta: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(0, Math.min(audio.duration || 0, audio.currentTime + delta));
  }, []);

  const seekTo = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = seconds;
  }, []);

  const setVolume = useCallback((v: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = v;
    setVolumeState(v);
  }, []);

  const toggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !audio.muted;
    setIsMuted(audio.muted);
  }, []);

  const skipNext = useCallback(() => {
    setCurrentIndex((prev) => Math.min(prev + 1, queue.length - 1));
  }, [queue.length]);

  const skipPrev = useCallback(() => {
    setCurrentIndex((prev) => Math.max(prev - 1, 0));
  }, []);

  const dismissError = useCallback(() => setStreamError(null), []);

  return (
    <PlayerContext.Provider
      value={{
        audioRef,
        queue,
        currentIndex,
        isPlaying,
        isVisible,
        currentTime,
        duration,
        volume,
        isMuted,
        streamError,
        autoPlay,
        playTrack,
        enqueue,
        enqueueAll,
        clearQueue,
        togglePlay,
        seek,
        seekTo,
        setVolume,
        toggleMute,
        skipNext,
        skipPrev,
        dismissError,
        toggleAutoPlay,
      }}
    >
      {/* Single hidden audio element controlled by context */}
      <audio ref={audioRef} preload="metadata" />
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used inside PlayerProvider");
  return ctx;
}
