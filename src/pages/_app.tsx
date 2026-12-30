import type { AppProps } from 'next/app';
import Head from 'next/head';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { Newsreader, DM_Sans } from 'next/font/google';
import { MotionConfig } from 'framer-motion';
import '@/styles/globals.css';
import { LoungeProvider } from '@/context/LoungeContext';
import { PreviewAudioProvider } from '@/context/PreviewAudioContext';
import { ActiveRoomGuardProvider } from '@/context/ActiveRoomGuardContext';
import { HotkeysProvider } from 'react-hotkeys-hook';
import { NocturneTooltipProvider } from '@/components/ui/Tooltip';
import { NocturneToaster } from '@/components/ui/NocturneToaster';
import { Header } from '@/components/layout/Header';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { MiniPlayer } from '@/components/layout/MiniPlayer';
import { PersistentMediaHost } from '@/components/layout/PersistentMediaHost';
import { PersistentPreviewHost } from '@/components/layout/PersistentPreviewHost';

const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['400', '500'],
  style: ['normal', 'italic'],
  variable: '--font-serif',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-sans',
  display: 'swap',
});

const SearchModal = dynamic(
  () => import('@/components/lounge/SearchModal').then((m) => m.SearchModal),
  { ssr: false }
);
const CreateRoomModal = dynamic(
  () => import('@/components/lounge/CreateRoomModal').then((m) => m.CreateRoomModal),
  { ssr: false }
);

export default function App({ Component, pageProps }: AppProps) {
  const router = useRouter();
  const usesDesktopKissaGrain =
    router.pathname === '/' ||
    router.pathname === '/rooms' ||
    router.pathname === '/room' ||
    router.pathname.startsWith('/room/');

  return (
    <MotionConfig reducedMotion="user">
      <LoungeProvider>
        <PreviewAudioProvider>
          <ActiveRoomGuardProvider>
            <HotkeysProvider initiallyActiveScopes={['*']}>
              <NocturneTooltipProvider>
                <Head>
                  <title>NOCTURNE | Synced listening rooms</title>
                  <meta
                    name="description"
                    content="A synced hi-fi listening lounge with shared queues, YouTube and Spotify playlist imports, artwork or video stage switching, Listener Passes, and session receipts"
                  />
                  <meta property="og:site_name" content="NOCTURNE" />
                  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
                  <style
                    dangerouslySetInnerHTML={{
                      __html: `@media (min-width: 768px) { :root { --font-serif: ${newsreader.style.fontFamily}; --font-sans: ${dmSans.style.fontFamily}; } }`,
                    }}
                  />
                </Head>
                <div className="font-sans flex min-h-[100dvh] flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] w-full max-w-full overflow-x-clip transition-colors duration-200 relative">
                  <div
                    aria-hidden="true"
                    className={usesDesktopKissaGrain ? 'nocturne-film-grain md:hidden' : 'nocturne-film-grain'}
                  />
                  <Header />
                  <main className="flex-1 w-full max-w-full overflow-x-clip">
                    <Component {...pageProps} />
                  </main>
                  <PersistentMediaHost />
                  <PersistentPreviewHost />
                  <MiniPlayer />
                  <MobileBottomNav />
                  <SearchModal />
                  <CreateRoomModal />
                </div>
                <NocturneToaster />
              </NocturneTooltipProvider>
            </HotkeysProvider>
          </ActiveRoomGuardProvider>
        </PreviewAudioProvider>
      </LoungeProvider>
    </MotionConfig>
  );
}
