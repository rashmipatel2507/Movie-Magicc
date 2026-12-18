import React, { useState } from 'react';
import { CalendarClock, ChevronRight, PlayCircle, Star, X } from 'lucide-react';
import { CategoryId, Movie } from '../types/cinema';
import { MoviePoster } from './MoviePoster';

interface NowShowingSectionProps {
  movies: Movie[];
  totalAvailableCount: number;
  activeCategory: CategoryId;
  searchQuery: string;
  showAll: boolean;
  onToggleViewAll: () => void;
  onBookNow: (movie: Movie) => void;
  onResetFilters: () => void;
}

const CATEGORY_TITLES: Record<CategoryId, string> = {
  'now-showing': 'Now Showing',
  upcoming: 'Upcoming Movies',
  trending: 'Trending Movies',
  'top-rated': 'Top Rated',
  popular: 'Popular Movies',
};

export const NowShowingSection: React.FC<NowShowingSectionProps> = ({
  movies,
  totalAvailableCount,
  activeCategory,
  searchQuery,
  showAll,
  onToggleViewAll,
  onBookNow,
  onResetFilters,
}) => {
  const [upcomingNoticeMovie, setUpcomingNoticeMovie] = useState<Movie | null>(null);

  const sectionTitle = searchQuery.trim()
    ? 'Search Results'
    : CATEGORY_TITLES[activeCategory];

  const handleCardAction = (movie: Movie) => {
    if (movie.status !== 'now_showing') {
      setUpcomingNoticeMovie(movie);
      return;
    }
    onBookNow(movie);
  };

  return (
    <section id="now-showing" className="mx-auto max-w-[1280px] px-4 pt-5 pb-14 sm:px-8">
      {/* Section Header: Heading + View All */}
      <div className="mb-6 flex items-end justify-between border-b border-[#D7C09E] pb-3.5">
        <div>
          <h2 className="font-serif-display text-2xl font-bold tracking-tight text-[#2C1810] sm:text-3xl">
            {sectionTitle}
          </h2>
          <p className="mt-1 text-xs text-[#6B4A35]">
            {searchQuery.trim()
              ? `Showing ${movies.length} matches for “${searchQuery.trim()}”`
              : `Displaying ${movies.length} of ${totalAvailableCount} curated films`}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleViewAll}
          className="group inline-flex items-center gap-1 text-sm font-semibold text-[#7A4419] transition-colors hover:text-[#2C1810] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C88A3B]"
        >
          <span>{showAll ? 'Show Featured (12)' : 'View All'}</span>
          <ChevronRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
        </button>
      </div>

      {/* Empty State */}
      {movies.length === 0 ? (
        <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] px-6 py-12 text-center shadow-sm">
          <p className="font-serif-display text-xl font-semibold text-[#2C1810]">
            No movies matched your filters
          </p>
          <p className="mt-2 text-sm text-[#6B4A35]">
            Try clearing your language, genre, or search filters to explore all 33+ titles.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-5 rounded-full bg-[#3A2014] px-6 py-2.5 text-sm font-semibold text-[#FAF4E8] transition-colors hover:bg-[#522D1C]"
          >
            View Now Showing
          </button>
        </div>
      ) : (
        /* Horizontally arranged 6-column movie card grid */
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6 lg:gap-5">
          {movies.map((movie) => {
            const isBookable = movie.status === 'now_showing';
            return (
              <article
                key={movie.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[#D8C2A2] bg-[#FAF4E8] shadow-[0_6px_18px_rgba(44,24,16,0.08)] transition-all duration-200 hover:-translate-y-1 hover:border-[#C88A3B] hover:shadow-[0_14px_26px_rgba(44,24,16,0.14)]"
              >
                {/* Movie Poster */}
                <div className="aspect-[3/4] w-full overflow-hidden">
                  <MoviePoster movie={movie} className="h-full w-full" />
                </div>

                {/* Card Body: Title, Language · Year, Star Rating, Book Now button */}
                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    <h3 className="font-serif-display line-clamp-2 min-h-[2.6rem] text-[15px] font-bold leading-snug text-[#2C1810]">
                      {movie.title}
                    </h3>

                    <p className="mt-1 truncate text-[11px] font-medium text-[#7A563E]">
                      {movie.language} &middot; {movie.genres[0]}
                    </p>

                    <div className="mt-1.5 flex items-center justify-between text-xs font-semibold text-[#5B3C2B] tabular-nums">
                      <div className="flex items-center gap-1">
                        <Star
                          className="h-3.5 w-3.5 fill-[#C88A3B] text-[#C88A3B]"
                          aria-hidden="true"
                        />
                        <span>{movie.rating.toFixed(1)}</span>
                        <span aria-hidden="true" className="text-[#B69B79]">
                          /
                        </span>
                        <span className="text-[#7B5D47]">5</span>
                      </div>
                      <span className="font-mono-ticket text-[11px] text-[#8C521E]">
                        {isBookable ? `₹${movie.basePrice}` : 'TBA'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCardAction(movie)}
                    className={`mt-3.5 w-full rounded-xl px-3 py-2.5 text-center text-xs font-semibold tracking-wide transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C88A3B] whitespace-nowrap ${
                      isBookable
                        ? 'bg-[#3A2014] text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]'
                        : 'border border-[#C88A3B] bg-[#EFE2CA] text-[#4A2E20] hover:bg-[#E4CFAF]'
                    }`}
                  >
                    Book Now
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Upcoming / Uncertain Availability Modal */}
      {upcomingNoticeMovie && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0D07]/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Upcoming release status"
        >
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-[#C88A3B] bg-[#FAF4E8] shadow-2xl">
            <div className="flex items-center justify-between bg-[#26140C] px-6 py-4 text-[#FAF4E8]">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-5 w-5 text-[#DFB16B]" />
                <h3 className="font-serif-display text-lg font-bold">Upcoming Release</h3>
              </div>
              <button
                type="button"
                onClick={() => setUpcomingNoticeMovie(null)}
                aria-label="Close notice"
                className="rounded-full p-1 text-[#EAD8BE] hover:bg-[#3F2316]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6">
              <p className="text-xs font-semibold tracking-wider text-[#8C521E] uppercase">
                {upcomingNoticeMovie.status === 'upcoming_uncertain'
                  ? 'Availability Uncertain — Release TBA'
                  : 'Coming Soon to Theatres'}
              </p>
              <h4 className="font-serif-display mt-1 text-2xl font-bold text-[#2C1810]">
                {upcomingNoticeMovie.title}
              </h4>
              <p className="mt-1 text-xs font-medium text-[#6B4A35]">
                {upcomingNoticeMovie.language} &middot; {upcomingNoticeMovie.genres.join(' · ')} &middot; {upcomingNoticeMovie.releaseDate}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-[#4A2E20]">
                {upcomingNoticeMovie.synopsis}
              </p>
              <div className="mt-4 rounded-xl border border-[#D8C19F] bg-[#F5EBD9] p-3 text-xs text-[#5B3C2B]">
                Showtimes and seat reservations are not open yet for this upcoming title. Check back once theatrical release dates are finalized.
              </div>
              <div className="mt-5 flex flex-wrap justify-end gap-2">
                {upcomingNoticeMovie.trailerUrl && (
                  <a
                    href={upcomingNoticeMovie.trailerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#8C521E] px-4 py-2 text-xs font-semibold text-[#3A2014] hover:bg-[#EFE2CA]"
                  >
                    <PlayCircle className="h-4 w-4" />
                    <span>Watch Trailer</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setUpcomingNoticeMovie(null)}
                  className="rounded-full bg-[#3A2014] px-5 py-2 text-xs font-semibold text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
