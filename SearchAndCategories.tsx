import React from 'react';
import { Award, CalendarClock, Film, Flame, RotateCcw, Search, Sparkles, X } from 'lucide-react';
import { CategoryId } from '../types/cinema';

interface SearchAndCategoriesProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onSearchSubmit: (e: React.FormEvent) => void;
  activeCategory: CategoryId;
  onSelectCategory: (cat: CategoryId) => void;
  selectedLanguage: string;
  onLanguageChange: (val: string) => void;
  selectedGenre: string;
  onGenreChange: (val: string) => void;
  selectedMinRating: string;
  onMinRatingChange: (val: string) => void;
  selectedYear: string;
  onYearChange: (val: string) => void;
  availableYears: number[];
  onResetFilters: () => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
}

const CATEGORIES: { id: CategoryId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'now-showing', label: 'Now Showing', icon: Film },
  { id: 'upcoming', label: 'Upcoming Movies', icon: CalendarClock },
  { id: 'trending', label: 'Trending Movies', icon: Flame },
  { id: 'top-rated', label: 'Top Rated', icon: Award },
  { id: 'popular', label: 'Popular Movies', icon: Sparkles },
];

const LANGUAGES = ['All', 'Telugu', 'Hindi', 'Tamil', 'Malayalam', 'Kannada', 'English'];
const GENRES = [
  'All',
  'Action',
  'Romance',
  'Drama',
  'Comedy',
  'Thriller',
  'Horror',
  'Sci-Fi',
  'Adventure',
  'Animation',
  'Family',
];

export const SearchAndCategories: React.FC<SearchAndCategoriesProps> = ({
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  activeCategory,
  onSelectCategory,
  selectedLanguage,
  onLanguageChange,
  selectedGenre,
  onGenreChange,
  selectedMinRating,
  onMinRatingChange,
  selectedYear,
  onYearChange,
  availableYears,
  onResetFilters,
  searchInputRef,
}) => {
  const hasActiveFilter =
    searchQuery.trim() !== '' ||
    selectedLanguage !== 'All' ||
    selectedGenre !== 'All' ||
    selectedMinRating !== 'All' ||
    selectedYear !== 'All';

  return (
    <section className="mx-auto max-w-[1280px] px-4 pt-8 pb-4 sm:px-8">
      {/* Large Rounded Search Bar */}
      <form
        onSubmit={onSearchSubmit}
        role="search"
        aria-label="Search movies"
        className="mx-auto flex max-w-3xl items-center rounded-full border-2 border-[#C88A3B]/55 bg-[#FAF4E8] p-1.5 shadow-[0_8px_24px_rgba(44,24,16,0.08)] transition-shadow focus-within:border-[#8C521E] focus-within:shadow-[0_10px_28px_rgba(44,24,16,0.14)]"
      >
        <div className="flex flex-1 items-center gap-3 pl-4">
          <Search className="h-5 w-5 shrink-0 text-[#7A4B2A]" aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search for movies..."
            aria-label="Search for movies"
            className="w-full bg-transparent py-2.5 text-sm text-[#2C1810] placeholder:text-[#8A6B54] focus:outline-none sm:text-base"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="rounded-full p-1 text-[#7A4B2A] transition-colors hover:bg-[#EADBC0] hover:text-[#2C1810]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className="shrink-0 rounded-full bg-[#3A2014] px-6 py-2.5 text-sm font-semibold text-[#FAF4E8] transition-colors hover:bg-[#522D1C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C88A3B] sm:px-8"
        >
          Search
        </button>
      </form>

      {/* Horizontal Category Panel with Icons & Separators */}
      <div className="mx-auto mt-6 max-w-5xl">
        <div
          role="tablist"
          aria-label="Movie categories"
          className="flex flex-wrap items-center justify-center gap-1 rounded-2xl border border-[#D8C19F] bg-[#EFE2CA]/80 px-3 py-2 shadow-sm lg:flex-nowrap lg:justify-between lg:px-5"
        >
          {CATEGORIES.map((category, index) => {
            const Icon = category.icon;
            const isActive = activeCategory === category.id;
            return (
              <React.Fragment key={category.id}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelectCategory(category.id)}
                  className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-[#8C521E] ${
                    isActive
                      ? 'bg-[#3A2014] text-[#FAF4E8] shadow-sm'
                      : 'text-[#4A2E20] hover:bg-[#E4D1B0] hover:text-[#2C1810]'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${isActive ? 'text-[#DFB16B]' : 'text-[#9C6226]'}`} />
                  <span>{category.label}</span>
                </button>
                {index < CATEGORIES.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="hidden h-5 w-px bg-[#CBB18D] lg:block"
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Language, Genre, Rating, Release Year Filters */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="filter-language" className="text-xs font-semibold text-[#5B3C2B]">
              Language
            </label>
            <select
              id="filter-language"
              value={selectedLanguage}
              onChange={(e) => onLanguageChange(e.target.value)}
              className="rounded-xl border border-[#D5BC99] bg-[#FAF4E8] px-3 py-1.5 text-xs font-semibold text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang === 'All' ? 'All Languages' : lang}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="filter-genre" className="text-xs font-semibold text-[#5B3C2B]">
              Genre
            </label>
            <select
              id="filter-genre"
              value={selectedGenre}
              onChange={(e) => onGenreChange(e.target.value)}
              className="rounded-xl border border-[#D5BC99] bg-[#FAF4E8] px-3 py-1.5 text-xs font-semibold text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
            >
              {GENRES.map((genre) => (
                <option key={genre} value={genre}>
                  {genre === 'All' ? 'All Genres' : genre}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="filter-rating" className="text-xs font-semibold text-[#5B3C2B]">
              Rating
            </label>
            <select
              id="filter-rating"
              value={selectedMinRating}
              onChange={(e) => onMinRatingChange(e.target.value)}
              className="rounded-xl border border-[#D5BC99] bg-[#FAF4E8] px-3 py-1.5 text-xs font-semibold text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
            >
              <option value="All">All Ratings</option>
              <option value="4.8">4.8+ Stars</option>
              <option value="4.6">4.6+ Stars</option>
              <option value="4.5">4.5+ Stars</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="filter-year" className="text-xs font-semibold text-[#5B3C2B]">
              Year
            </label>
            <select
              id="filter-year"
              value={selectedYear}
              onChange={(e) => onYearChange(e.target.value)}
              className="rounded-xl border border-[#D5BC99] bg-[#FAF4E8] px-3 py-1.5 text-xs font-semibold text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
            >
              <option value="All">All Years</option>
              {availableYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 rounded-xl border border-[#C88A3B] bg-[#EFE2CA] px-3 py-1.5 text-xs font-semibold text-[#3A2014] transition-colors hover:bg-[#E4CFAF]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
