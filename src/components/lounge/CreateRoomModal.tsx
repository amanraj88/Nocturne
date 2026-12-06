import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import type { MoodAtmosphereId } from '@/lib/moodAtmospheres';
import { Disc, X, Loader2, Globe, Lock } from 'lucide-react';

const PRESET_TITLES = [
  'Ishq & Late Nights',
  'Toote Dil & Rain',
  'Desi House Party',
  'Raat Bhar Padhai',
];

const MOOD_OPTIONS: Array<{ id: MoodAtmosphereId; activeClass: string }> = [
  {
    id: 'Romantic',
    activeClass:
      'bg-rose-500/15 border-rose-500/55 text-[var(--text-primary)] shadow-[0_0_0_2px_rgba(244,63,94,0.16)]',
  },
  {
    id: 'Sad',
    activeClass:
      'bg-indigo-500/15 border-indigo-400/55 text-[var(--text-primary)] shadow-[0_0_0_2px_rgba(99,102,241,0.16)]',
  },
  {
    id: 'Party',
    activeClass:
      'bg-fuchsia-500/15 border-fuchsia-400/55 text-[var(--text-primary)] shadow-[0_0_0_2px_rgba(217,70,239,0.16)]',
  },
  {
    id: 'Study',
    activeClass:
      'bg-emerald-500/15 border-emerald-400/55 text-[var(--text-primary)] shadow-[0_0_0_2px_rgba(16,185,129,0.16)]',
  },
  {
    id: 'English',
    activeClass:
      'bg-sky-500/15 border-sky-400/55 text-[var(--text-primary)] shadow-[0_0_0_2px_rgba(56,189,248,0.16)]',
  },
];

export const CreateRoomModal: React.FC = () => {
  const router = useRouter();
  const { isCreateRoomOpen, setIsCreateRoomOpen, createRoom, addTrackToQueue } = useLounge();
  const [title, setTitle] = useState('');
  const [selectedMood, setSelectedMood] = useState<MoodAtmosphereId>('Romantic');
  const [isPublic, setIsPublic] = useState(true);
  const [starterYoutubeUrl, setStarterYoutubeUrl] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCreateRoomOpen(false);
    };
    if (isCreateRoomOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCreateRoomOpen, setIsCreateRoomOpen]);

  if (!isCreateRoomOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || creating) return;
    setCreating(true);
    setCreateError(null);

    try {
      const artworkId =
        selectedMood === 'Party' || selectedMood === 'English'
          ? 'noc-03'
          : selectedMood === 'Romantic'
            ? 'noc-01'
            : 'noc-02';

      const newRoom = await createRoom({
        title: title.trim(),
        vibeTag: selectedMood,
        mood: selectedMood,
        isPrivate: !isPublic,
        isPublic,
        mode: 'collaborative',
        artworkId,
      });

      // If optional starter YouTube URL was provided, enqueue it immediately
      if (starterYoutubeUrl.trim()) {
        const url = starterYoutubeUrl.trim();
        const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
        const match = url.match(regExp);
        const videoId = match && match[2].length === 11 ? match[2] : null;

        if (videoId) {
          await addTrackToQueue({
            title: title.trim() + ' — Opening Track',
            artist: 'YouTube',
            youtubeId: videoId,
            durationSeconds: 180,
            albumArt: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            artworkId,
            sourceType: 'youtube',
          });
        }
      }

      setIsCreateRoomOpen(false);
      setTitle('');
      setSelectedMood('Romantic');
      setIsPublic(true);
      setStarterYoutubeUrl('');
      void router.push(`/room/${newRoom.slug}?mood=${encodeURIComponent(selectedMood)}`);
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Could not create this room. Try again.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-lounge-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
    >
      <div
        className="fixed inset-0"
        onClick={() => {
          if (!creating) setIsCreateRoomOpen(false);
        }}
      />

      <div className="relative z-10 w-[calc(100vw-1.5rem)] max-w-lg mx-auto rounded-2xl bg-white/95 dark:bg-[#13131A]/95 backdrop-blur-2xl border border-black/10 dark:border-white/12 shadow-[0_24px_64px_rgba(0,0,0,0.18),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.12)] overflow-hidden transition-colors">
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-lg bg-[#F43F5E]/15 border border-[#F43F5E]/30 flex items-center justify-center text-[#FB7185] shrink-0">
              <Disc className="w-[18px] h-[18px]" />
            </span>
            <div>
              <h3 id="create-lounge-title" className="font-syne text-base font-bold text-[var(--text-primary)] tracking-tight">
                Start a Listening Room
              </h3>
              <p className="text-xs text-[var(--text-muted)]">Synced playback · Shared FIFO queue</p>
            </div>
          </div>
          <button
            type="button"
            disabled={creating}
            onClick={() => setIsCreateRoomOpen(false)}
            className="w-8 h-8 rounded-lg bg-[var(--bg-recessed)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit}>
          <div className="p-5 sm:p-6 space-y-5 max-h-[calc(100dvh-10rem)] overflow-y-auto">
            {/* Field 1: Room Title */}
            <div>
              <label htmlFor="room-title-input" className="text-xs font-medium text-[var(--text-primary)] mb-1.5 block">
                Room Title *
              </label>
              <input
                id="room-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                minLength={2}
                maxLength={60}
                placeholder="e.g. Ishq & Late Nights"
                required
                className="w-full h-10 px-3.5 rounded-lg bg-[var(--bg-recessed)] border border-[var(--border-subtle)] focus:border-[#F43F5E]/55 focus:shadow-[0_0_0_3px_rgba(244,63,94,0.14)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-all"
              />
              {/* Quick-fill preset chips */}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {PRESET_TITLES.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTitle(preset)}
                    className="btn-nocturne-glass h-7 px-3 rounded-full text-[11px] font-medium transition-all"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Field 2: Select Mood (Interactive 5-Atmosphere Selector) */}
            <div>
              <label className="text-xs font-medium text-[var(--text-primary)] mb-1.5 block">
                Room Mood
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {MOOD_OPTIONS.map((mood) => {
                  const isActive = selectedMood === mood.id;
                  return (
                    <button
                      key={mood.id}
                      type="button"
                      onClick={() => setSelectedMood(mood.id)}
                      className={`h-8 px-3 rounded-lg text-xs font-medium border transition-all text-center truncate ${
                        isActive
                          ? mood.activeClass
                          : 'bg-[var(--bg-recessed)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {mood.id}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Field 3: Room Visibility (Public / Private) */}
            <div>
              <label className="text-xs font-medium text-[var(--text-primary)] mb-1.5 block">
                Room Visibility
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsPublic(true)}
                  className={`h-10 px-3 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-2 border ${
                    isPublic
                      ? 'bg-[var(--bg-thumb)] border-[#F43F5E]/55 text-[var(--text-primary)]'
                      : 'bg-[var(--bg-recessed)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Public · Listed</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPublic(false)}
                  className={`h-10 px-3 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-2 border ${
                    !isPublic
                      ? 'bg-[var(--bg-thumb)] border-[#F43F5E]/55 text-[var(--text-primary)]'
                      : 'bg-[var(--bg-recessed)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  <span>Private · Invite Only</span>
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                {isPublic
                  ? 'Visible in the community Rooms directory and saved to your My Rooms library.'
                  : 'Hidden from public listings — accessible only via invite link and your My Rooms library.'}
              </p>
            </div>

            {/* Field 4: Optional Starter YouTube URL */}
            <div>
              <label htmlFor="starter-youtube-url" className="text-xs font-medium text-[var(--text-primary)] mb-1.5 block">
                Starter YouTube URL (optional)
              </label>
              <input
                id="starter-youtube-url"
                type="url"
                value={starterYoutubeUrl}
                onChange={(e) => setStarterYoutubeUrl(e.target.value)}
                placeholder="Paste a YouTube link to play first..."
                className="w-full h-10 px-3.5 rounded-lg bg-[var(--bg-recessed)] border border-[var(--border-subtle)] focus:border-[#F43F5E]/55 focus:shadow-[0_0_0_3px_rgba(244,63,94,0.14)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-all"
              />
            </div>

            {createError && (
              <div className="p-3 rounded-lg bg-[#F43F5E]/15 border border-[#F43F5E]/40 text-[#F43F5E] text-xs">
                {createError}
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="px-5 sm:px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-recessed)]/40 flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={creating}
              onClick={() => setIsCreateRoomOpen(false)}
              className="btn-nocturne-glass h-9 px-4 rounded-lg text-xs font-medium transition-all disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating || !title.trim()}
              className="btn-nocturne-primary h-9 px-5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-50"
            >
              {creating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Creating…</span>
                </>
              ) : (
                <span>Create Room</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
