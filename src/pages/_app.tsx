import type { AppProps } from 'next/app';
import Head from 'next/head';
import '@/styles/globals.css';
import { LoungeProvider } from '@/context/LoungeContext';
import { Header } from '@/components/layout/Header';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { SearchModal } from '@/components/lounge/SearchModal';
import { CreateRoomModal } from '@/components/lounge/CreateRoomModal';
import { MiniPlayer } from '@/components/layout/MiniPlayer';

export default function App({ Component, pageProps }: AppProps) {
  return (
    <LoungeProvider>
      <Head>
        <title>NOCTURNE — Listen to YouTube together</title>
        <meta
          name="description"
          content="Independent electronic music culture-inspired social listening lounge."
        />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <div
        className="font-sans flex min-h-[100dvh] flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] selection:bg-[#FF5C8A] selection:text-white w-full max-w-full overflow-x-hidden transition-colors duration-200"
      >
        <Header />
        <main className="flex-1 w-full max-w-full overflow-x-hidden">
          <Component {...pageProps} />
        </main>
        <MiniPlayer />
        <MobileBottomNav />
        <SearchModal />
        <CreateRoomModal />
      </div>
    </LoungeProvider>
  );
}
