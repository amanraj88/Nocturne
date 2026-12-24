import React from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { HeroSection } from '@/components/home/HeroSection';
import { LiveLoungesGrid } from '@/components/home/LiveLoungesGrid';
import { Footer } from '@/components/layout/Footer';
import { getAppOrigin } from '@/lib/utils';

export default function Home() {
  const router = useRouter();
  const { currentRoom, currentTrack } = useLounge();
  const hasMiniPlayer = Boolean(
    currentRoom?.id && currentRoom?.slug && currentTrack && router.pathname !== '/room/[id]'
  );
  const origin = getAppOrigin();
  const title = 'NOCTURNE | Listen to YouTube together';
  const description = 'Start a room, paste any YouTube link or playlist into the queue, and listen together in real time.';

  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={origin} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
      </Head>
      <div
        className={`flex flex-col w-full max-w-full min-w-0 overflow-x-clip min-h-full ${
          hasMiniPlayer
            ? 'pb-[calc(9rem+env(safe-area-inset-bottom))]'
            : 'pb-[calc(5.25rem+env(safe-area-inset-bottom))]'
        } md:pb-0`}
      >
        <HeroSection />
        <LiveLoungesGrid />
        <Footer />
      </div>
    </>
  );
}
