import React, { useRef, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { STARTER_TAPES, StarterTape } from '@/data/starterTapes';
import { LandingTopBar } from '@/components/home/LandingTopBar';
import { LandingHero } from '@/components/home/LandingHero';
import { SpinningRoomsList } from '@/components/home/SpinningRoomsList';
import { LandingFooter } from '@/components/home/LandingFooter';
import { ElasticLine } from '@/components/ui/tactile/ElasticLine';
import { getAppOrigin } from '@/lib/utils';

export default function Home() {
  const router = useRouter();
  const { currentRoom, currentTrack } = useLounge();
  const heroInputRef = useRef<HTMLInputElement>(null);
  const [previewTape, setPreviewTape] = useState<StarterTape>(STARTER_TAPES[0]);

  const hasMiniPlayer = Boolean(
    currentRoom?.id && currentRoom?.slug && currentTrack && router.pathname !== '/room/[id]'
  );
  const origin = getAppOrigin();
  const title = 'nocturne | Listen together, in exact time.';
  const description = 'Paste a YouTube link. Share one room. Hear every second in sync.';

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
        className={`nocturne-kissa-stage relative flex flex-col w-full max-w-full min-w-0 overflow-x-clip min-h-[100dvh] ${
          hasMiniPlayer
            ? 'pb-[calc(9rem+env(safe-area-inset-bottom))]'
            : 'pb-[calc(5.25rem+env(safe-area-inset-bottom))]'
        } md:pb-0`}
      >
        <div aria-hidden="true" className="nocturne-grain" />
        <LandingTopBar />
        <div className="flex-1 flex flex-col justify-between">
          <div>
            <LandingHero inputRef={heroInputRef} previewTape={previewTape} />
            <div className="max-w-[1160px] mx-auto px-5 sm:px-8">
              <ElasticLine />
            </div>
            <SpinningRoomsList
              onFocusHeroInput={focusHeroInput}
              onPreviewTape={setPreviewTape}
            />
          </div>
          <LandingFooter />
        </div>
      </div>
    </>
  );
}
