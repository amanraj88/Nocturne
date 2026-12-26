import React, { useRef } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { LandingTopBar } from '@/components/home/LandingTopBar';
import { LandingHero } from '@/components/home/LandingHero';
import { SpinningRoomsList } from '@/components/home/SpinningRoomsList';
import { LandingFooter } from '@/components/home/LandingFooter';
import { getAppOrigin } from '@/lib/utils';

export default function Home() {
  const router = useRouter();
  const { currentRoom, currentTrack } = useLounge();
  const heroInputRef = useRef<HTMLInputElement>(null);

  const hasMiniPlayer = Boolean(
    currentRoom?.id && currentRoom?.slug && currentTrack && router.pathname !== '/room/[id]'
  );
  const origin = getAppOrigin();
  const title = 'nocturne | Listen to the same song, at the same second.';
  const description = 'Drop a YouTube link, send the URL, and hear every chorus together.';

  const focusHeroInput = () => {
    heroInputRef.current?.focus();
    heroInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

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
        className={`nocturne-kissa relative flex flex-col w-full max-w-full min-w-0 overflow-x-clip min-h-[100dvh] ${
          hasMiniPlayer
            ? 'pb-[calc(9rem+env(safe-area-inset-bottom))]'
            : 'pb-[calc(5.25rem+env(safe-area-inset-bottom))]'
        } md:pb-0`}
      >
        <div aria-hidden="true" className="nocturne-grain" />
        <LandingTopBar />
        <div className="flex-1 flex flex-col justify-between">
          <div>
            <LandingHero inputRef={heroInputRef} />
            <SpinningRoomsList onFocusHeroInput={focusHeroInput} />
          </div>
          <LandingFooter />
        </div>
      </div>
    </>
  );
}
