import React, { useRef, useState } from 'react';
import type { GetStaticProps } from 'next';
import fs from 'node:fs';
import path from 'node:path';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { useActiveRoomGuard } from '@/context/ActiveRoomGuardContext';
import { STARTER_TAPES, StarterTape } from '@/data/starterTapes';
import { HeroSection } from '@/components/home/HeroSection';
import { LiveLoungesGrid } from '@/components/home/LiveLoungesGrid';
import { Footer } from '@/components/layout/Footer';
import { LandingTopBar } from '@/components/home/LandingTopBar';
import { LandingHero } from '@/components/home/LandingHero';
import { SpinningRoomsList } from '@/components/home/SpinningRoomsList';
import { LandingFooter } from '@/components/home/LandingFooter';
import { CrateMarqueeStrip } from '@/components/home/CrateMarqueeStrip';
import { LandingShowcaseBands } from '@/components/home/LandingShowcaseBands';
import { ElasticLine } from '@/components/ui/tactile/ElasticLine';
import { getAppOrigin } from '@/lib/utils';

interface HomeProps {
  spiderAssetSrc: string | null;
}

export const getStaticProps: GetStaticProps<HomeProps> = async () => {
  const assetsDir = path.join(process.cwd(), 'public', 'assets');
  const candidates = ['nocturne-spider.webp', 'nocturne-spider.png'];
  const found = candidates.find((name) => fs.existsSync(path.join(assetsDir, name)));
  return {
    props: {
      spiderAssetSrc: found ? `/assets/${found}` : null,
    },
  };
};

export default function Home({ spiderAssetSrc = null }: HomeProps) {
  const router = useRouter();
  const { currentRoom, currentTrack, launchStarterTape, setIsCreateRoomOpen } = useLounge();
  const { guardRoomAction } = useActiveRoomGuard();
  const heroInputRef = useRef<HTMLInputElement>(null);
  const [previewTape, setPreviewTape] = useState<StarterTape>(STARTER_TAPES[0]);

  const hasMiniPlayer = Boolean(
    currentRoom?.id && currentRoom?.slug && currentTrack && router.pathname !== '/room/[id]'
  );
  const origin = getAppOrigin();
  const title = 'NOCTURNE | Listen to the same song, at the same second';
  const description =
    'A synced hi-fi listening lounge with shared queues, YouTube and Spotify playlist imports, artwork or video stage switching, Listener Passes, and session receipts';

  const focusHeroInput = () => {
    heroInputRef.current?.focus();
    heroInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleLaunchPreview = async (tape: StarterTape) => {
    guardRoomAction({
      targetSlugOrId: tape.id,
      onProceed: async () => {
        try {
          const room = await launchStarterTape(tape);
          if (room?.slug) {
            void router.push(`/room/${room.slug}?mood=${encodeURIComponent(tape.mood)}`);
          }
        } catch {
          void router.push('/rooms');
        }
      },
    });
  };

  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta property="og:site_name" content="NOCTURNE" />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={origin} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
      </Head>

      {/* Mobile (< 768px): Exact PRE_7A Homepage */}
      <div
        className={`md:hidden flex flex-col w-full max-w-full min-w-0 overflow-x-clip min-h-full bg-[#F5F2EB] dark:bg-[#000000] text-[#181512] dark:text-[#F5F2EB] ${
          hasMiniPlayer
            ? 'pb-[calc(9rem+env(safe-area-inset-bottom))]'
            : 'pb-[calc(5.25rem+env(safe-area-inset-bottom))]'
        }`}
      >
        <HeroSection />
        <LiveLoungesGrid />
        <Footer />
      </div>

      {/* Desktop (>= 768px): Pass 7D Tactile Homepage */}
      <div className="hidden md:flex nocturne-kissa-stage relative flex-col w-full max-w-full min-w-0 overflow-x-clip min-h-[100dvh]">
        <div aria-hidden="true" className="nocturne-grain" />
        <LandingTopBar spiderAssetSrc={spiderAssetSrc} />
        <div className="flex-1 flex flex-col justify-between">
          <div>
            <LandingHero
              inputRef={heroInputRef}
              previewTape={previewTape}
              onLaunchPreview={handleLaunchPreview}
            />
            <div className="w-full max-w-[1480px] mx-auto px-5 sm:px-8 lg:px-10 xl:px-12">
              <ElasticLine />
            </div>
            <SpinningRoomsList
              onFocusHeroInput={focusHeroInput}
              onPreviewTape={setPreviewTape}
            />
            <CrateMarqueeStrip />
            <LandingShowcaseBands
              onOpenRoom={() =>
                guardRoomAction({
                  onProceed: () => setIsCreateRoomOpen(true),
                })
              }
            />
          </div>
          <LandingFooter />
        </div>
      </div>
    </>
  );
}
