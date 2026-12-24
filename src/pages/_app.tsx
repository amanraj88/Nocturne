import type { AppProps } from 'next/app';
import Head from 'next/head';
import dynamic from 'next/dynamic';
import { MotionConfig } from 'framer-motion';
import '@/styles/globals.css';
import { LoungeProvider } from '@/context/LoungeContext';
import { HotkeysProvider } from 'react-hotkeys-hook';
import { NocturneTooltipProvider } from '@/components/ui/Tooltip';
import { NocturneToaster } from '@/components/ui/NocturneToaster';
import { Header } from '@/components/layout/Header';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { MiniPlayer } from '@/components/layout/MiniPlayer';
import { PersistentMediaHost } from '@/components/layout/PersistentMediaHost';

const SearchModal = dynamic(
  () => import('@/components/lounge/SearchModal').then((m) => m.SearchModal),
  { ssr: false }
);
const CreateRoomModal = dynamic(
  () => import('@/components/lounge/CreateRoomModal').then((m) => m.CreateRoomModal),
  { ssr: false }
);

export default function App({ Component, pageProps }: AppProps) {
  return (
    <MotionConfig reducedMotion="user">
      <LoungeProvider>
        <HotkeysProvider initiallyActiveScopes={['*']}>
          <NocturneTooltipProvider>
            <Head>
              <title>NOCTURNE | Listen to YouTube together</title>
              <meta
                name="description"
                content="Independent electronic music culture-inspired social listening room."
              />
              <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
            </Head>
            <div
              className="font-sans flex min-h-[100dvh] flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] w-full max-w-full overflow-x-clip transition-colors duration-200 relative"
            >
              <div aria-hidden="true" className="nocturne-film-grain" />
              <Header />
              <main className="flex-1 w-full max-w-full overflow-x-clip">
                <Component {...pageProps} />
              </main>
              <PersistentMediaHost />
            <MiniPlayer />
              <MobileBottomNav />
              <SearchModal />
              <CreateRoomModal />
            </div>
            <NocturneToaster />
          </NocturneTooltipProvider>
        </HotkeysProvider>
      </LoungeProvider>
    </MotionConfig>
  );
}
