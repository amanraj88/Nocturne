import React, { useState, useEffect, useRef } from 'react';
import { Drawer } from '@base-ui/react/drawer';
import { useLounge } from '@/context/LoungeContext';
import { Search, X, Upload, Paperclip, AlertCircle, Music, ListMusic, Loader2 } from 'lucide-react';
import { ArtworkRenderer } from '@/components/artwork';
import { formatTime, parseYouTubeVideoId } from '@/lib/utils';
import { detectPlaylistUrl } from '@/lib/playlistParser';
import {
  PlaylistImportProgress,
  PlaylistPreviewData,
  fetchPlaylistPreview,
  runProgressivePlaylistImport,
} from '@/lib/playlistImport';
import { TrackSourceType } from '@/types';

interface SearchCatalogItem {
  id: string;
  youtubeId?: string;
  title: string;
  artist: string;
  albumArt: string;
  artworkId: 'noc-01' | 'noc-02' | 'noc-03';
  durationSeconds: number;
  sourceType: TrackSourceType;
  audioUrl?: string;
}

export const SearchModal: React.FC = () => {
  const {
    isSearchOpen,
    setIsSearchOpen,
    addTrackToQueue,
    addTracksBatch,
    setPlaylistImporting,
    emitPlaylistImportNotice,
    loadLocalAudioFiles,
    currentRoom,
  } = useLounge();

  const [activeTab, setActiveTab] = useState<'youtube' | 'local'>('youtube');
  const [query, setQuery] = useState('');
  const [addedIds, setAddedIds] = useState<string[]>([]);
  const [addingId, setAddingId] = useState<string | null>(null);

  const [pasteError, setPasteError] = useState<string | null>(null);
  const [pasteInfo, setPasteInfo] = useState<{
    videoId: string;
    title: string;
    artist: string;
    thumbnail: string;
    durationSeconds: number;
  } | null>(null);
  const [isFetchingInfo, setIsFetchingInfo] = useState(false);

  const [playlistPreview, setPlaylistPreview] = useState<PlaylistPreviewData | null>(null);
  const [isFetchingPlaylist, setIsFetchingPlaylist] = useState(false);
  const [playlistError, setPlaylistError] = useState<string | null>(null);
  const [importProgress, setImportProgress] = useState<PlaylistImportProgress | null>(null);
  const playlistFetchAbortRef = useRef<AbortController | null>(null);
  const importAbortRef = useRef<AbortController | null>(null);
  const importCancelledRef = useRef(false);

  const [liveResults, setLiveResults] = useState<SearchCatalogItem[]>([]);
  const [searchStatus, setSearchStatus] = useState<'idle' | 'loading' | 'available' | 'unavailable' | 'error'>('idle');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isDesktopViewport, setIsDesktopViewport] = useState(true);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(min-width: 768px)');
    setIsDesktopViewport(mql.matches);
    const onChange = (e: MediaQueryListEvent) => setIsDesktopViewport(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  const trimmedQuery = query.trim();
  const detectedPlaylist = detectPlaylistUrl(trimmedQuery);
  const detectedVideoId = detectedPlaylist ? null : parseYouTubeVideoId(trimmedQuery);

  // Detect & preview Spotify (playlist / album / track) and YouTube / YT Music playlists
  useEffect(() => {
    if (!detectedPlaylist) {
      playlistFetchAbortRef.current?.abort();
      setPlaylistPreview(null);
      setIsFetchingPlaylist(false);
      setPlaylistError(null);
      return;
    }

    const controller = new AbortController();
    playlistFetchAbortRef.current?.abort();
    playlistFetchAbortRef.current = controller;
    setIsFetchingPlaylist(true);
    setPlaylistError(null);
    setPasteInfo(null);
    setPasteError(null);
    setLiveResults([]);
    setSearchStatus('idle');
    setSearchError(null);

    const timer = window.setTimeout(async () => {
      const result = await fetchPlaylistPreview({
        url: trimmedQuery,
        displayProvider: detectedPlaylist.displayProvider,
        fallbackKind: detectedPlaylist.kind,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setIsFetchingPlaylist(false);
      if (result.ok) {
        setPlaylistPreview(result.preview);
        setPlaylistError(null);
      } else if (!result.aborted) {
        setPlaylistPreview(null);
        setPlaylistError(result.error);
      }
    }, 250);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [trimmedQuery, detectedPlaylist?.provider, detectedPlaylist?.kind, detectedPlaylist?.playlistId, detectedPlaylist?.displayProvider]);

  useEffect(() => {
    return () => {
      playlistFetchAbortRef.current?.abort();
      importAbortRef.current?.abort();
    };
  }, []);

  // Validate and fetch metadata when a YouTube link or 11-char ID is detected in unified search bar
  useEffect(() => {
    if (!detectedVideoId) {
      setPasteInfo(null);
      setIsFetchingInfo(false);
      setPasteError(null);
      return;
    }

    let cancelled = false;
    setIsFetchingInfo(true);
    setPasteError(null);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/youtube/info?id=${encodeURIComponent(detectedVideoId)}`);
        const data = await res.json();
        if (cancelled) return;
        setIsFetchingInfo(false);

        if (!res.ok || data.valid === false) {
          setPasteInfo(null);
          setPasteError(data.error || 'Video could not be loaded or is restricted.');
          return;
        }

        setPasteInfo({
          videoId: detectedVideoId,
          title: data.title || `YouTube Video (${detectedVideoId})`,
          artist: data.artist || 'YouTube',
          thumbnail: data.thumbnail || `https://i.ytimg.com/vi/${detectedVideoId}/hqdefault.jpg`,
          durationSeconds: Number.isFinite(data.durationSeconds) ? data.durationSeconds : 0,
        });
      } catch {
        if (!cancelled) {
          setIsFetchingInfo(false);
          setPasteInfo(null);
          setPasteError('Could not verify this YouTube link. Check your connection.');
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [detectedVideoId]);

  // Keyword YouTube search when input is not a direct link/ID or Spotify/YouTube playlist
  useEffect(() => {
    const term = query.trim();
    if (!term || detectedVideoId || detectedPlaylist) {
      setLiveResults([]);
      setSearchStatus('idle');
      setSearchError(null);
      return;
    }

    if (term.length > 100) {
      setLiveResults([]);
      setSearchError('Paste a valid YouTube or Spotify link, or shorten your search term');
      setSearchStatus('error');
      return;
    }

    let cancelled = false;
    setSearchStatus('loading');
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/youtube/search?q=${encodeURIComponent(term)}`);
        const data = await response.json();
        if (cancelled) return;
        if (!response.ok || !data.available) {
          setLiveResults([]);
          setSearchError(typeof data.error === 'string' ? data.error : null);
          setSearchStatus(!response.ok || data.error ? 'error' : 'unavailable');
          return;
        }
        setSearchError(null);
        const roomArtwork = currentRoom.artworkId || 'noc-01';
        const items = Array.isArray(data.results)
          ? data.results
          : Array.isArray(data.items)
          ? data.items
          : [];
        setLiveResults(
          items
            .filter((item: any) => item && (item.id || item.videoId))
            .map((item: any) => {
              const ytId = item.videoId || item.id;
              return {
                id: `youtube-${ytId}`,
                youtubeId: ytId,
                title: item.title || 'Untitled YouTube video',
                artist: item.channelTitle || item.channel || 'YouTube',
                albumArt: item.thumbnailUrl || `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
                artworkId: roomArtwork,
                durationSeconds: Number.isFinite(item.durationSeconds) ? item.durationSeconds : 0,
                sourceType: 'youtube' as const,
              };
            })
        );
        setSearchStatus('available');
      } catch {
        if (!cancelled) {
          setLiveResults([]);
          setSearchError('YouTube search request failed.');
          setSearchStatus('error');
        }
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, detectedVideoId, detectedPlaylist, currentRoom.artworkId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsSearchOpen(false);
    };
    if (isSearchOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSearchOpen, setIsSearchOpen]);

  if (!isSearchOpen && isDesktopViewport) return null;

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard?.readText();
      if (typeof text === 'string' && text.trim()) {
        setQuery(text.trim());
        setPasteError(null);
        return;
      }
    } catch {
      // Clipboard unavailable — fall back cleanly to focusing input
    }
    searchInputRef.current?.focus();
  };

  const handleAdd = async (result: SearchCatalogItem) => {
    const keyId = result.youtubeId || result.id;
    if (addedIds.includes(keyId) || addingId === keyId) return;
    setAddingId(keyId);
    const didAdd = await addTrackToQueue({
      youtubeId: result.youtubeId,
      sourceType: result.sourceType,
      title: result.title,
      artist: result.artist,
      albumArt: result.albumArt,
      artworkId: result.artworkId,
      durationSeconds: result.durationSeconds,
      audioUrl: result.audioUrl,
    });
    setAddingId(null);
    if (!didAdd) return;
    setAddedIds((prev) => [...prev, keyId]);
  };

  const handleStopPlaylistImport = () => {
    importCancelledRef.current = true;
    importAbortRef.current?.abort();
  };

  const handleStartPlaylistImport = async () => {
    if (!playlistPreview || importProgress?.active) return;

    const total =
      playlistPreview.provider === 'youtube'
        ? playlistPreview.resolvedTracks.length
        : playlistPreview.unresolvedTracks.length;
    if (total === 0) {
      setPlaylistError('No playable tracks found in this playlist');
      return;
    }

    importCancelledRef.current = false;
    importAbortRef.current?.abort();
    const controller = new AbortController();
    importAbortRef.current = controller;

    setPlaylistError(null);
    setImportProgress({
      active: true,
      playlistTitle: playlistPreview.playlistTitle,
      provider: playlistPreview.displayProvider,
      imported: 0,
      total,
    });
    setPlaylistImporting(true);

    try {
      const { importedTotal, error } = await runProgressivePlaylistImport({
        preview: playlistPreview,
        artworkId: currentRoom?.artworkId || 'noc-01',
        signal: controller.signal,
        isCancelled: () => importCancelledRef.current,
        addTracksBatch,
        onProgress: (imported, progressTotal) => {
          setImportProgress((prev) =>
            prev ? { ...prev, imported, total: progressTotal } : null
          );
        },
      });

      if (importedTotal > 0) {
        await emitPlaylistImportNotice(importedTotal, playlistPreview.playlistTitle);
      }
      if (error) {
        setPlaylistError(error);
      } else if (!importCancelledRef.current) {
        setQuery('');
        setPlaylistPreview(null);
      }
    } finally {
      setImportProgress(null);
      setPlaylistImporting(false);
    }
  };

  const handleAddDetectedVideo = async () => {
    if (!detectedVideoId || isFetchingInfo || !pasteInfo || pasteInfo.videoId !== detectedVideoId) return;
    const chosenArtwork = currentRoom.artworkId || 'noc-01';
    setAddingId(detectedVideoId);
    const didAdd = await addTrackToQueue({
      sourceType: 'youtube',
      youtubeId: detectedVideoId,
      title: pasteInfo.title,
      artist: pasteInfo.artist,
      albumArt: pasteInfo.thumbnail || `/artwork/${chosenArtwork}.svg`,
      artworkId: chosenArtwork,
      durationSeconds: pasteInfo.durationSeconds || 0,
    });
    setAddingId(null);
    if (!didAdd) return;
    setAddedIds((prev) => (prev.includes(detectedVideoId) ? prev : [...prev, detectedVideoId]));
    setQuery('');
    setPasteInfo(null);
  };

  const tabSwitcher = (
    <div
      role="tablist"
      aria-label="Song source"
      data-base-ui-swipe-ignore
      className="relative grid grid-cols-2 h-[42px] p-1 rounded-full bg-[#EAE5DC] dark:bg-[#080809] border border-black/[0.11] dark:border-[#222225]"
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-1 top-1 bottom-1 w-[calc(50%-4px)] rounded-full bg-[#FCFBF8] dark:bg-[#27272A] shadow-sm dark:shadow-[inset_0_1px_0_#3F3F46] will-change-transform transition-transform duration-150 ease-out motion-reduce:transition-none ${
          activeTab === 'youtube' ? 'translate-x-0' : 'translate-x-full'
        }`}
      />
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'youtube'}
        onClick={() => setActiveTab('youtube')}
        className={`relative z-10 rounded-full text-[13px] font-medium flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343] ${
          activeTab === 'youtube'
            ? 'text-[#141312] dark:text-[#F5F5F4] font-semibold'
            : 'text-[#5C564E] dark:text-[#8E8E93]'
        }`}
      >
        <span>YouTube</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'local'}
        onClick={() => setActiveTab('local')}
        className={`relative z-10 rounded-full text-[13px] font-medium flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343] ${
          activeTab === 'local'
            ? 'text-[#141312] dark:text-[#F5F5F4] font-semibold'
            : 'text-[#5C564E] dark:text-[#8E8E93]'
        }`}
      >
        <span>Local File</span>
      </button>
    </div>
  );

  const visibleResults = liveResults.filter(
    (item) => !(item.title || '').includes('[TEST-TONE]') && item.sourceType !== 'fixture'
  );

  const youtubeTabContent = (
    <div className="space-y-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      {/* Unified Search + Paste Bar */}
      <div className="rounded-full min-h-[46px] pl-4 pr-1 bg-[#FCFBF8] dark:bg-[#080809] border border-black/[0.12] dark:border-[#222225] focus-within:border-black/[0.35] dark:focus-within:border-[#3F3F46] flex items-center gap-2 transition-colors">
        <Search className="w-4 h-4 text-[#6E685F] dark:text-[#8E8E93] shrink-0 pointer-events-none" aria-hidden="true" />
        <input
          ref={searchInputRef}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search YouTube or paste a YouTube or Spotify link..."
          aria-label="Search YouTube or paste a YouTube or Spotify link"
          className="flex-1 min-w-0 bg-transparent border-0 p-0 text-[16px] md:text-sm text-[#141312] dark:text-[#F5F5F4] placeholder:text-[#6E685F] dark:placeholder:text-[#7A7A82] focus:outline-none focus:ring-0"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              playlistFetchAbortRef.current?.abort();
              setQuery('');
              setPasteInfo(null);
              setPasteError(null);
              setPlaylistPreview(null);
              setPlaylistError(null);
            }}
            aria-label="Clear search"
            className="min-h-[36px] min-w-[36px] w-9 h-9 rounded-full flex items-center justify-center text-[#6E685F] dark:text-[#8E8E93] shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={() => void handlePasteFromClipboard()}
          aria-label="Paste YouTube or Spotify link"
          title="Paste link"
          className="min-h-[44px] min-w-[44px] w-11 h-11 rounded-full flex items-center justify-center text-[#6E685F] dark:text-[#A1A1AA] hover:text-[#141312] dark:hover:text-[#F5F5F4] active:scale-95 transition-transform shrink-0"
        >
          <Paperclip className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Inline Spotify / YouTube Playlist Preview & Progressive Import */}
      {(detectedPlaylist || importProgress?.active) && (
        <div className="space-y-2">
          {importProgress?.active ? (
            <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#111113] border border-black/[0.10] dark:border-[#222225] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1 flex items-center gap-2.5">
                  <Loader2 className="w-4 h-4 animate-spin text-[#B53024] dark:text-[#E55343] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#141312] dark:text-[#F5F5F4] truncate">
                      {importProgress.playlistTitle}
                    </p>
                    <p className="text-[12px] text-[#5C564E] dark:text-[#8E8E93] nocturne-tabular">
                      Adding {importProgress.imported} of {importProgress.total} from {importProgress.provider}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleStopPlaylistImport}
                  className="rounded-full min-h-[34px] px-3.5 text-xs font-semibold bg-black/[0.06] dark:bg-[#1C1C1F] border border-black/[0.10] dark:border-[#323236] text-[#141312] dark:text-[#F5F5F4] shrink-0"
                >
                  Stop
                </button>
              </div>
              <div className="w-full h-1.5 rounded-full bg-black/[0.08] dark:bg-white/[0.10] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#B53024] dark:bg-[#E55343] transition-[width] duration-200"
                  style={{
                    width: `${
                      importProgress.total > 0
                        ? Math.min(100, Math.round((importProgress.imported / importProgress.total) * 100))
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          ) : isFetchingPlaylist ? (
            <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#111113] border border-black/[0.10] dark:border-[#222225] p-3.5 flex items-center gap-3">
              <div className="w-[46px] h-[46px] rounded-[10px] nocturne-shimmer shrink-0" />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="h-3.5 w-3/4 rounded nocturne-shimmer" />
                <div className="h-3 w-1/2 rounded nocturne-shimmer" />
              </div>
            </div>
          ) : playlistPreview ? (
            <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#111113] border border-black/[0.10] dark:border-[#222225] p-3.5 flex items-center gap-3">
              <div className="w-[46px] h-[46px] rounded-[10px] bg-black/[0.05] dark:bg-white/[0.07] flex items-center justify-center text-[#141312] dark:text-[#F5F5F4] shrink-0">
                <ListMusic className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-[#141312] dark:text-[#F5F5F4] truncate">
                  {playlistPreview.playlistTitle}
                </p>
                <p className="text-[12px] text-[#5C564E] dark:text-[#8E8E93] truncate mt-0.5 nocturne-tabular">
                  {playlistPreview.displayProvider},{' '}
                  {playlistPreview.provider === 'youtube'
                    ? playlistPreview.resolvedTracks.length
                    : playlistPreview.unresolvedTracks.length}{' '}
                  {playlistPreview.kind === 'track' ? 'track' : 'tracks'}
                  {playlistPreview.truncatedByEmbedLimit ? ', first 100 shown' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleStartPlaylistImport()}
                className="rounded-full min-h-[34px] px-3.5 text-xs font-semibold shrink-0 transition-transform active:scale-95 bg-[#141312] text-[#F5F2EB] dark:bg-[#E8E8E6] dark:text-[#0A0A0B]"
              >
                {playlistPreview.kind === 'track' ? 'Import Track' : 'Import All'}
              </button>
            </div>
          ) : null}

          {playlistError && (
            <div
              role="alert"
              className="p-3 rounded-[14px] bg-[#B53024]/10 dark:bg-[#E55343]/15 border border-[#B53024]/25 dark:border-[#E55343]/30 text-[#B53024] dark:text-[#E55343] text-xs flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{playlistError}</span>
            </div>
          )}
        </div>
      )}

      {/* Inline Detected Link Card */}
      {detectedVideoId && (
        <div className="space-y-2">
          {isFetchingInfo && (
            <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#111113] border border-black/[0.10] dark:border-[#222225] p-3.5 flex items-center gap-3">
              <div className="w-[46px] h-[46px] rounded-[10px] nocturne-shimmer shrink-0" />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="h-3.5 w-3/4 rounded nocturne-shimmer" />
                <div className="h-3 w-1/2 rounded nocturne-shimmer" />
              </div>
            </div>
          )}

          {pasteInfo && !isFetchingInfo && (
            <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#111113] border border-black/[0.10] dark:border-[#222225] p-3 flex items-center gap-3">
              <img
                src={pasteInfo.thumbnail}
                alt=""
                className="w-[46px] h-[46px] rounded-[10px] object-cover bg-black/20 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-[#141312] dark:text-[#F5F5F4] truncate">
                  {pasteInfo.title}
                </p>
                <p className="text-[12px] text-[#5C564E] dark:text-[#8E8E93] truncate mt-0.5 nocturne-tabular">
                  {pasteInfo.artist}
                  {pasteInfo.durationSeconds > 0 ? ` · ${formatTime(pasteInfo.durationSeconds)}` : ''}
                </p>
              </div>
              {(() => {
                const isAdded = addedIds.includes(detectedVideoId);
                return (
                  <button
                    type="button"
                    disabled={isAdded || addingId === detectedVideoId}
                    onClick={() => void handleAddDetectedVideo()}
                    className={`rounded-full min-h-[34px] px-3.5 text-xs font-semibold shrink-0 transition-transform active:scale-95 ${
                      isAdded
                        ? 'bg-black/[0.05] dark:bg-white/[0.08] text-[#5C564E] dark:text-[#8E8E93]'
                        : 'bg-[#141312] text-[#F5F2EB] dark:bg-[#E8E8E6] dark:text-[#0A0A0B]'
                    }`}
                  >
                    {isAdded ? '✓ Added' : addingId === detectedVideoId ? 'Adding…' : 'Add'}
                  </button>
                );
              })()}
            </div>
          )}

          {pasteError && (
            <div
              role="alert"
              className="p-3 rounded-[14px] bg-[#B53024]/10 dark:bg-[#E55343]/15 border border-[#B53024]/25 dark:border-[#E55343]/30 text-[#B53024] dark:text-[#E55343] text-xs flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{pasteError}</span>
            </div>
          )}
        </div>
      )}

      {/* Search Results Inset Card */}
      {!detectedVideoId && !detectedPlaylist && searchStatus === 'loading' && (
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#6E685F] dark:text-[#8E8E93] mb-2">
            Results
          </p>
          <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#111113] border border-black/[0.10] dark:border-[#222225] overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {[1, 2, 3].map((n) => (
              <div key={n} className="p-3 flex items-center gap-3">
                <div className="w-[46px] h-[46px] rounded-[10px] nocturne-shimmer shrink-0" />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="h-3.5 w-3/4 rounded nocturne-shimmer" />
                  <div className="h-3 w-1/2 rounded nocturne-shimmer" />
                </div>
                <div className="w-14 h-8 rounded-full nocturne-shimmer shrink-0" />
              </div>
            ))}
          </div>
        </div>
      )}

      {!detectedVideoId && !detectedPlaylist && searchStatus === 'available' && visibleResults.length > 0 && (
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#6E685F] dark:text-[#8E8E93] mb-2">
            Results
          </p>
          <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#111113] border border-black/[0.10] dark:border-[#222225] overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {visibleResults.map((item) => {
              const keyId = item.youtubeId || item.id;
              const isAdded = addedIds.includes(keyId);
              const isAdding = addingId === keyId;

              return (
                <div key={keyId} className="px-3.5 py-2.5 flex items-center gap-3">
                  <div className="w-[46px] h-[46px] rounded-[10px] overflow-hidden bg-black/10 dark:bg-black/40 shrink-0">
                    {item.albumArt ? (
                      <img
                        src={item.albumArt}
                        alt=""
                        width={46}
                        height={46}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ArtworkRenderer artworkId={item.artworkId} className="w-full h-full" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-[#141312] dark:text-[#F5F5F4] truncate">
                      {item.title}
                    </p>
                    <p className="text-[12px] text-[#5C564E] dark:text-[#8E8E93] truncate mt-0.5 nocturne-tabular">
                      {item.artist}
                      {item.durationSeconds > 0 ? ` · ${formatTime(item.durationSeconds)}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => !isAdded && void handleAdd(item)}
                    disabled={isAdded || isAdding}
                    className={`rounded-full min-h-[34px] px-3.5 text-xs font-semibold shrink-0 transition-transform active:scale-95 ${
                      isAdded
                        ? 'bg-black/[0.05] dark:bg-white/[0.08] text-[#5C564E] dark:text-[#8E8E93] cursor-default'
                        : 'bg-black/[0.06] dark:bg-[#1C1C1F] border border-black/[0.10] dark:border-[#323236] text-[#141312] dark:text-[#F5F5F4]'
                    }`}
                  >
                    {isAdded ? '✓ Added' : isAdding ? 'Adding…' : 'Add'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!detectedVideoId && !detectedPlaylist && searchStatus === 'available' && visibleResults.length === 0 && (
        <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#111113] border border-black/[0.10] dark:border-[#222225] p-6 text-center">
          <p className="text-xs font-medium text-[#141312] dark:text-[#F5F5F4]">No matching videos found</p>
          <p className="text-[12px] text-[#5C564E] dark:text-[#8E8E93] mt-1">
            Try another search term or paste a YouTube link directly.
          </p>
        </div>
      )}

      {!detectedVideoId && !detectedPlaylist && (searchStatus === 'error' || searchStatus === 'unavailable') && (
        <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#111113] border border-black/[0.10] dark:border-[#222225] p-5 text-center">
          <p className="text-xs font-medium text-[#141312] dark:text-[#F5F5F4]">
            {searchStatus === 'error' && searchError ? searchError : 'Paste a YouTube link above to queue a track.'}
          </p>
        </div>
      )}

      {!query.trim() && (
        <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#111113] border border-black/[0.10] dark:border-[#222225] p-6 text-center flex flex-col items-center gap-2">
          <Music className="w-6 h-6 text-[#6E685F] dark:text-[#8E8E93]" aria-hidden="true" />
          <p className="text-xs text-[#5C564E] dark:text-[#8E8E93] max-w-[240px] leading-relaxed">
            Search YouTube by song or artist, or paste any YouTube or Spotify link to add it to Up Next
          </p>
        </div>
      )}
    </div>
  );

  const localTabContent = (
    <div className="pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#111113] border border-black/[0.10] dark:border-[#222225] p-6 text-center flex flex-col items-center gap-3">
        <div className="w-11 h-11 rounded-full bg-black/[0.05] dark:bg-white/[0.07] flex items-center justify-center text-[#5C564E] dark:text-[#A1A1AA]">
          <Upload className="w-5 h-5" aria-hidden="true" />
        </div>
        <div>
          <p className="text-sm font-semibold text-[#141312] dark:text-[#F5F5F4]">Load audio from this device</p>
          <p className="text-xs text-[#5C564E] dark:text-[#8E8E93] mt-1 max-w-[250px] leading-relaxed">
            Supports MP3, WAV, FLAC, M4A, and OGG. Shared room uploads up to 25 MB.
          </p>
        </div>
        <label className="cursor-pointer mt-1 inline-flex items-center justify-center min-h-[42px] px-5 rounded-full bg-[#141312] text-[#F5F2EB] dark:bg-[#E8E8E6] dark:text-[#0A0A0B] text-xs font-semibold active:scale-95 transition-transform">
          <span>Select file</span>
          <input
            type="file"
            accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac"
            multiple
            className="sr-only"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                loadLocalAudioFiles(e.target.files);
                setIsSearchOpen(false);
              }
            }}
          />
        </label>
      </div>
    </div>
  );

  if (!isDesktopViewport) {
    return (
      <Drawer.Root
        open={isSearchOpen}
        onOpenChange={(open) => setIsSearchOpen(open)}
        swipeDirection="down"
      >
        <Drawer.VirtualKeyboardProvider>
          <Drawer.Portal>
            <Drawer.Backdrop className="nocturne-create-backdrop fixed inset-0 z-50" />
            <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
              <Drawer.Popup
                className="nocturne-drawer-popup nocturne-create-shell w-full max-h-[88dvh] flex flex-col rounded-t-[28px] rounded-b-none border-t border-[rgba(20,19,18,0.14)] dark:border-[#52525B] overflow-hidden outline-none"
                style={{ paddingBottom: 'var(--drawer-keyboard-inset, 0px)' }}
              >
                <div className="shrink-0 h-12 flex items-center justify-center">
                  <span aria-hidden="true" className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/25" />
                </div>
                <div className="shrink-0 flex items-center justify-between px-4 pb-3 border-b border-[var(--border-subtle)]">
                  <Drawer.Title className="font-sans text-[18px] font-semibold tracking-[-0.02em] text-[#141312] dark:text-[#F5F5F4]">
                    Add Song
                  </Drawer.Title>
                  <Drawer.Close
                    render={
                      <button
                        type="button"
                        aria-label="Close Add Song drawer"
                        className="min-h-[44px] min-w-[44px] w-11 h-11 rounded-full bg-[#F5F2EB] dark:bg-[#18181B] border border-[rgba(20,19,18,0.14)] dark:border-[#27272A] flex items-center justify-center text-[#5C564E] dark:text-[#A1A1AA] shrink-0"
                      />
                    }
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </Drawer.Close>
                </div>

                <div className="shrink-0 px-4 pt-3">{tabSwitcher}</div>

                <Drawer.Content className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4">
                  <div
                    role="tabpanel"
                    aria-hidden={activeTab !== 'youtube'}
                    className={activeTab === 'youtube' ? 'block' : 'hidden'}
                  >
                    {youtubeTabContent}
                  </div>
                  <div
                    role="tabpanel"
                    aria-hidden={activeTab !== 'local'}
                    className={activeTab === 'local' ? 'block' : 'hidden'}
                  >
                    {localTabContent}
                  </div>
                </Drawer.Content>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.VirtualKeyboardProvider>
      </Drawer.Root>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="search-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in"
    >
      <div className="fixed inset-0" onClick={() => setIsSearchOpen(false)} />

      <div className="relative z-10 w-full max-w-lg rounded-[20px] bg-[#FCFBF8] dark:bg-[#0B0B0C] border border-black/[0.12] dark:border-[#27272A] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)] shrink-0">
          <h3 id="search-modal-title" className="font-sans text-[17px] font-semibold tracking-[-0.02em] text-[#141312] dark:text-[#F5F5F4]">
            Add Song
          </h3>
          <button
            type="button"
            onClick={() => setIsSearchOpen(false)}
            className="w-8 h-8 rounded-full bg-[#F5F2EB] dark:bg-[#18181B] border border-black/[0.12] dark:border-[#27272A] flex items-center justify-center text-[#5C564E] dark:text-[#A1A1AA] hover:text-[#141312] dark:hover:text-[#F5F5F4] transition-colors"
            aria-label="Close Add Song dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-4 shrink-0">{tabSwitcher}</div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5">
          <div
            role="tabpanel"
            aria-hidden={activeTab !== 'youtube'}
            className={activeTab === 'youtube' ? 'block' : 'hidden'}
          >
            {youtubeTabContent}
          </div>
          <div
            role="tabpanel"
            aria-hidden={activeTab !== 'local'}
            className={activeTab === 'local' ? 'block' : 'hidden'}
          >
            {localTabContent}
          </div>
        </div>
      </div>
    </div>
  );
};
