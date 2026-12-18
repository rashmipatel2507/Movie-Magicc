import React from 'react';
import { ArrowRight } from 'lucide-react';
import { HeroArtwork } from './HeroArtwork';

interface HeroSectionProps {
  onExploreMovies: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({ onExploreMovies }) => {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-[#2B160E] via-[#3A2014] to-[#211009] text-[#FAF4E8]">
      {/* Warm cinematic ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/4 h-96 w-96 rounded-full bg-[radial-gradient(circle,rgba(200,138,59,0.22),transparent_70%)] blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-12 bottom-0 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(223,177,107,0.18),transparent_68%)] blur-2xl"
      />

      {/* Top & bottom subtle horizontal film strip accents */}
      <div aria-hidden="true" className="film-strip-horizontal h-3.5 w-full opacity-55" />

      <div className="relative mx-auto grid max-w-[1280px] grid-cols-1 items-center gap-8 px-6 py-10 sm:px-10 md:py-14 lg:grid-cols-12 lg:gap-10 lg:py-16">
        {/* Left Copy Column */}
        <div className="z-10 flex flex-col items-start lg:col-span-6">
          <h1 className="font-serif-display max-w-xl text-4xl font-bold leading-[1.12] tracking-tight text-[#FAF4E8] [text-wrap:balance] sm:text-5xl lg:text-[3.45rem]">
            Your Next Movie <span className="text-[#DFB16B] italic">Awaits...</span>
          </h1>

          <p className="mt-4 max-w-md text-base font-normal leading-relaxed text-[#EAD8BE] sm:text-lg">
            Book tickets. Sit back. Enjoy the show!
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onExploreMovies}
              className="group inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#D9A054] to-[#C07D2E] px-7 py-3.5 text-sm font-semibold tracking-wide text-[#24120B] shadow-[0_8px_20px_rgba(0,0,0,0.35)] transition-all duration-200 hover:-translate-y-0.5 hover:from-[#E5B26B] hover:to-[#CE8A39] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#DFB16B]"
            >
              <span>Explore Movies</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
            </button>
          </div>
        </div>

        {/* Right Cinema Visual Column */}
        <div className="z-10 lg:col-span-6">
          <HeroArtwork />
        </div>
      </div>

      <div aria-hidden="true" className="film-strip-horizontal h-3.5 w-full opacity-55" />
    </section>
  );
};
