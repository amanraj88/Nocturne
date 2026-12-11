import React from 'react';
import Head from 'next/head';
import { HeroSection } from '@/components/home/HeroSection';
import { LiveLoungesGrid } from '@/components/home/LiveLoungesGrid';
import { Footer } from '@/components/layout/Footer';

export default function Home() {
  return (
    <>
      <Head>
        <title>NOCTURNE — Listen to YouTube together</title>
      </Head>
      <div className="flex flex-col min-h-full pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-0">
        <HeroSection />
        <LiveLoungesGrid />
        <Footer />
      </div>
    </>
  );
}
