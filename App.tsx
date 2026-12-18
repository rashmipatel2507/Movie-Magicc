import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { BookingFlow } from './components/BookingFlow';
import { HeroSection } from './components/HeroSection';
import { Navbar } from './components/Navbar';
import { NowShowingSection } from './components/NowShowingSection';
import { SearchAndCategories } from './components/SearchAndCategories';
import {
  AboutView,
  ContactView,
  CustomerProfileView,
  OffersView,
} from './components/SecondaryViews';
import { SnacksSection } from './components/SnacksSection';
import { apiFetch } from './lib/api';
import {
  ActivePage,
  AuthUser,
  BookingRecord,
  CategoryId,
  Coupon,
  Movie,
  Showtime,
  SnackItem,
  Theatre,
} from './types/cinema';

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>('home');
  const [activeCategory, setActiveCategory] = useState<CategoryId>('now-showing');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('All');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [selectedMinRating, setSelectedMinRating] = useState<string>('All');
  const [selectedYear, setSelectedYear] = useState<string>('All');
  const [showAllMovies, setShowAllMovies] = useState<boolean>(false);

  const [movies, setMovies] = useState<Movie[]>([]);
  const [theatres, setTheatres] = useState<Theatre[]>([]);
  const [showtimes, setShowtimes] = useState<Showtime[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [snacks, setSnacks] = useState<SnackItem[]>([]);
  const [snackCart, setSnackCart] = useState<Record<string, number>>({});
  const [cartDrawerOpen, setCartDrawerOpen] = useState<boolean>(false);
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(true);

  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [myBookings, setMyBookings] = useState<BookingRecord[]>([]);

  const [bookingMovie, setBookingMovie] = useState<Movie | null>(null);
  const [initialCouponCode, setInitialCouponCode] = useState<string>('');

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const loadMovies = async () => {
    try {
      const res = await apiFetch<{ movies: Movie[] }>('/api/movies');
      setMovies(res.movies);
    } catch {
      // handled gracefully
    }
  };

  const loadCoupons = async () => {
    try {
      const res = await apiFetch<{ coupons: Coupon[] }>('/api/coupons');
      setCoupons(res.coupons);
    } catch {
      // handled gracefully
    }
  };

  const loadSnacks = async () => {
    try {
      const res = await apiFetch<{ snacks: SnackItem[] }>('/api/snacks');
      setSnacks(res.snacks);
    } catch {
      // handled gracefully
    }
  };

  const loadMyBookings = async (token: string) => {
    try {
      const res = await apiFetch<{ bookings: BookingRecord[] }>('/api/bookings/my', {
        token,
      });
      setMyBookings(res.bookings);
    } catch {
      setMyBookings([]);
    }
  };

  useEffect(() => {
    const savedToken = localStorage.getItem('moviebook_auth_token');
    if (savedToken) {
      apiFetch<{ user: AuthUser }>('/api/auth/me', { token: savedToken })
        .then((res) => {
          setAuthToken(savedToken);
          setCurrentUser(res.user);
          if (res.user.role === 'customer') {
            loadMyBookings(savedToken);
          }
        })
        .catch(() => {
          localStorage.removeItem('moviebook_auth_token');
        });
    }

    Promise.all([
      apiFetch<{ movies: Movie[] }>('/api/movies'),
      apiFetch<{ theatres: Theatre[] }>('/api/theatres'),
      apiFetch<{ showtimes: Showtime[] }>('/api/showtimes'),
      apiFetch<{ coupons: Coupon[] }>('/api/coupons'),
      apiFetch<{ snacks: SnackItem[] }>('/api/snacks'),
    ])
      .then(([mv, th, st, cp, sn]) => {
        setMovies(mv.movies);
        setTheatres(th.theatres);
        setShowtimes(st.showtimes);
        setCoupons(cp.coupons);
        setSnacks(sn.snacks);
      })
      .finally(() => setLoadingCatalog(false));
  }, []);

  const availableYears = useMemo(() => {
    const years = Array.from(new Set(movies.map((m) => m.releaseYear)));
    return years.sort((a, b) => b - a);
  }, [movies]);

  const filteredMovies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = [...movies];

    // Category filter (unless user searched globally)
    if (!q) {
      if (activeCategory === 'now-showing') {
        list = list.filter((m) => m.status === 'now_showing');
      } else if (activeCategory === 'upcoming') {
        list = list.filter((m) => m.status !== 'now_showing');
      } else if (activeCategory === 'trending') {
        list = list.filter((m) => m.isTrending);
      } else if (activeCategory === 'top-rated') {
        list = list.filter((m) => m.isTopRated || m.rating >= 4.8).sort((a, b) => b.rating - a.rating);
      } else if (activeCategory === 'popular') {
        list = list.filter((m) => m.isPopular);
      }
    }

    if (q) {
      list = list.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.language.toLowerCase().includes(q) ||
          m.director.toLowerCase().includes(q) ||
          m.genres.some((g) => g.toLowerCase().includes(q))
      );
    }

    if (selectedLanguage !== 'All') {
      list = list.filter((m) => m.language === selectedLanguage);
    }
    if (selectedGenre !== 'All') {
      list = list.filter((m) => m.genres.includes(selectedGenre));
    }
    if (selectedMinRating !== 'All') {
      const min = Number(selectedMinRating);
      list = list.filter((m) => m.rating >= min);
    }
    if (selectedYear !== 'All') {
      const yr = Number(selectedYear);
      list = list.filter((m) => m.releaseYear === yr);
    }

    return list;
  }, [
    movies,
    activeCategory,
    searchQuery,
    selectedLanguage,
    selectedGenre,
    selectedMinRating,
    selectedYear,
  ]);

  const displayedMovies = useMemo(() => {
    const hasFilter =
      searchQuery.trim() !== '' ||
      selectedLanguage !== 'All' ||
      selectedGenre !== 'All' ||
      selectedMinRating !== 'All' ||
      selectedYear !== 'All';

    if (showAllMovies || hasFilter || activePage === 'movies' || activeCategory !== 'now-showing') {
      return filteredMovies;
    }
    // Show 12 cards (2 clean 6-card horizontal rows) on homepage default
    return filteredMovies.slice(0, 12);
  }, [
    filteredMovies,
    showAllMovies,
    searchQuery,
    selectedLanguage,
    selectedGenre,
    selectedMinRating,
    selectedYear,
    activePage,
    activeCategory,
  ]);

  const handleNavigate = (page: ActivePage) => {
    if (page === 'admin' && currentUser?.role !== 'admin') {
      setAuthModalOpen(true);
      return;
    }
    if (page === 'profile' && !currentUser) {
      setAuthModalOpen(true);
      return;
    }
    setActivePage(page);
    if (page === 'movies') {
      setShowAllMovies(true);
    } else if (page === 'home') {
      setShowAllMovies(false);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearchIconClick = () => {
    if (activePage !== 'home' && activePage !== 'movies') {
      setActivePage('home');
    }
    setTimeout(() => {
      searchInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      searchInputRef.current?.focus();
    }, 80);
  };

  const handleExploreMovies = () => {
    setActiveCategory('now-showing');
    setSearchQuery('');
    const el = document.getElementById('now-showing');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleBookNow = (movie: Movie) => {
    setBookingMovie(movie);
    setInitialCouponCode('');
    setActivePage('booking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleApplyOfferAndBook = (coupon: Coupon) => {
    const defaultMovie = movies.find((m) => m.status === 'now_showing') || movies[0];
    if (defaultMovie) {
      setBookingMovie(defaultMovie);
    }
    setInitialCouponCode(coupon.code);
    setActivePage('booking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthSuccess = (token: string, user: AuthUser) => {
    localStorage.setItem('moviebook_auth_token', token);
    setAuthToken(token);
    setCurrentUser(user);
    if (user.role === 'admin') {
      setMyBookings([]);
      setActivePage('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      loadMyBookings(token);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('moviebook_auth_token');
    setAuthToken(null);
    setCurrentUser(null);
    setMyBookings([]);
    if (activePage === 'admin' || activePage === 'profile') {
      setActivePage('home');
    }
  };

  const handleCancelBooking = async (id: string) => {
    if (!authToken) return;
    try {
      await apiFetch(`/api/bookings/${id}/cancel`, {
        method: 'POST',
        token: authToken,
      });
      await loadMyBookings(authToken);
    } catch {
      // handled gracefully
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedLanguage('All');
    setSelectedGenre('All');
    setSelectedMinRating('All');
    setSelectedYear('All');
    setActiveCategory('now-showing');
    setShowAllMovies(false);
  };

  const handleAddSnack = (snackId: string, quantity: number) => {
    setSnackCart((prev) => ({
      ...prev,
      [snackId]: Math.min(10, (prev[snackId] ?? 0) + Math.max(1, quantity)),
    }));
  };

  const handleUpdateSnackQty = (snackId: string, quantity: number) => {
    setSnackCart((prev) => {
      if (quantity <= 0) {
        const next = { ...prev };
        delete next[snackId];
        return next;
      }
      return { ...prev, [snackId]: Math.min(10, quantity) };
    });
  };

  const handleRemoveSnack = (snackId: string) => {
    setSnackCart((prev) => {
      const next = { ...prev };
      delete next[snackId];
      return next;
    });
  };

  const handleClearSnackCart = () => {
    setSnackCart({});
  };

  const handleProceedToBookingWithSnacks = () => {
    const defaultMovie = bookingMovie || movies.find((m) => m.status === 'now_showing') || movies[0];
    if (defaultMovie) {
      setBookingMovie(defaultMovie);
      setActivePage('booking');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const totalSnackItems = useMemo(
    () => Object.values(snackCart).reduce((acc, q) => acc + (q > 0 ? q : 0), 0),
    [snackCart]
  );

  return (
    <div className="relative flex min-h-screen flex-col bg-[#F5EBD9] text-[#2C1810]">
      {/* Decorative Film Strips Along Left and Right Page Edges */}
      <div
        aria-hidden="true"
        className="film-strip-edge pointer-events-none fixed top-0 bottom-0 left-0 z-30 hidden w-4 opacity-90 xl:block"
      />
      <div
        aria-hidden="true"
        className="film-strip-edge pointer-events-none fixed top-0 right-0 bottom-0 z-30 hidden w-4 opacity-90 xl:block"
      />

      <Navbar
        activePage={activePage}
        currentUser={currentUser}
        onNavigate={handleNavigate}
        onSearchClick={handleSearchIconClick}
        onProfileClick={() => handleNavigate('profile')}
        onOpenAuth={() => setAuthModalOpen(true)}
        onLogout={handleLogout}
        bookingCount={myBookings.filter((b) => b.booking_status === 'confirmed').length}
        snackCartCount={totalSnackItems}
        onOpenSnackCart={() => {
          if (activePage !== 'home' && activePage !== 'snacks') {
            setActivePage('snacks');
          }
          setCartDrawerOpen(true);
        }}
      />

      <main className="flex-1 xl:px-4">
        {activePage === 'home' && (
          <>
            <HeroSection onExploreMovies={handleExploreMovies} />
            <SearchAndCategories
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onSearchSubmit={(e) => {
                e.preventDefault();
                document.getElementById('now-showing')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              activeCategory={activeCategory}
              onSelectCategory={(cat) => {
                setActiveCategory(cat);
                setShowAllMovies(false);
              }}
              selectedLanguage={selectedLanguage}
              onLanguageChange={setSelectedLanguage}
              selectedGenre={selectedGenre}
              onGenreChange={setSelectedGenre}
              selectedMinRating={selectedMinRating}
              onMinRatingChange={setSelectedMinRating}
              selectedYear={selectedYear}
              onYearChange={setSelectedYear}
              availableYears={availableYears}
              onResetFilters={handleResetFilters}
              searchInputRef={searchInputRef}
            />
            {loadingCatalog ? (
              <div className="mx-auto max-w-[1280px] px-8 py-12 text-center text-sm text-[#6B4A35]">
                Loading cinema catalog...
              </div>
            ) : (
              <NowShowingSection
                movies={displayedMovies}
                totalAvailableCount={filteredMovies.length}
                activeCategory={activeCategory}
                searchQuery={searchQuery}
                showAll={showAllMovies}
                onToggleViewAll={() => setShowAllMovies((prev) => !prev)}
                onBookNow={handleBookNow}
                onResetFilters={handleResetFilters}
              />
            )}
            <SnacksSection
              snacks={snacks}
              snackCart={snackCart}
              onAddSnack={handleAddSnack}
              onUpdateCartQty={handleUpdateSnackQty}
              onRemoveSnack={handleRemoveSnack}
              onClearCart={handleClearSnackCart}
              onProceedToBooking={handleProceedToBookingWithSnacks}
              cartDrawerOpen={cartDrawerOpen}
              onSetCartDrawerOpen={setCartDrawerOpen}
            />
          </>
        )}

        {activePage === 'movies' && (
          <div className="pt-2">
            <SearchAndCategories
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onSearchSubmit={(e) => {
                e.preventDefault();
                document.getElementById('now-showing')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              activeCategory={activeCategory}
              onSelectCategory={setActiveCategory}
              selectedLanguage={selectedLanguage}
              onLanguageChange={setSelectedLanguage}
              selectedGenre={selectedGenre}
              onGenreChange={setSelectedGenre}
              selectedMinRating={selectedMinRating}
              onMinRatingChange={setSelectedMinRating}
              selectedYear={selectedYear}
              onYearChange={setSelectedYear}
              availableYears={availableYears}
              onResetFilters={handleResetFilters}
              searchInputRef={searchInputRef}
            />
            <NowShowingSection
              movies={displayedMovies}
              totalAvailableCount={filteredMovies.length}
              activeCategory={activeCategory}
              searchQuery={searchQuery}
              showAll={true}
              onToggleViewAll={() => setShowAllMovies((prev) => !prev)}
              onBookNow={handleBookNow}
              onResetFilters={handleResetFilters}
            />
          </div>
        )}

        {activePage === 'snacks' && (
          <SnacksSection
            snacks={snacks}
            snackCart={snackCart}
            onAddSnack={handleAddSnack}
            onUpdateCartQty={handleUpdateSnackQty}
            onRemoveSnack={handleRemoveSnack}
            onClearCart={handleClearSnackCart}
            onProceedToBooking={handleProceedToBookingWithSnacks}
            cartDrawerOpen={cartDrawerOpen}
            onSetCartDrawerOpen={setCartDrawerOpen}
          />
        )}

        {activePage === 'offers' && (
          <OffersView
            coupons={coupons}
            onApplyOfferAndBook={handleApplyOfferAndBook}
            onBackHome={() => handleNavigate('home')}
          />
        )}

        {activePage === 'about' && (
          <AboutView
            theatres={theatres}
            onExploreMovies={() => handleNavigate('movies')}
          />
        )}

        {activePage === 'contact' && <ContactView />}

        {activePage === 'booking' && bookingMovie && (
          <BookingFlow
            initialMovie={bookingMovie}
            movies={movies}
            theatres={theatres}
            showtimes={showtimes}
            coupons={coupons}
            snacks={snacks}
            snackCart={snackCart}
            onAddSnack={handleAddSnack}
            onUpdateSnackQty={handleUpdateSnackQty}
            onRemoveSnack={handleRemoveSnack}
            initialCouponCode={initialCouponCode}
            currentUser={currentUser}
            authToken={authToken}
            onOpenAuth={() => setAuthModalOpen(true)}
            onBackHome={() => handleNavigate('home')}
            onBookingConfirmed={(bk) => {
              setMyBookings((prev) => [bk, ...prev]);
              setSnackCart({});
            }}
            onOpenProfile={() => handleNavigate('profile')}
          />
        )}

        {activePage === 'profile' && currentUser && authToken && currentUser.role === 'customer' && (
          <CustomerProfileView
            user={currentUser}
            authToken={authToken}
            bookings={myBookings}
            onProfileUpdated={(u) => setCurrentUser(u)}
            onCancelBooking={handleCancelBooking}
            onExploreMovies={() => handleNavigate('movies')}
            onBackHome={() => handleNavigate('home')}
          />
        )}

        {activePage === 'admin' && currentUser?.role === 'admin' && authToken && (
          <AdminDashboard
            authToken={authToken}
            onMoviesChanged={loadMovies}
            onCouponsChanged={loadCoupons}
            onSnacksChanged={loadSnacks}
            onBackToSite={() => handleNavigate('home')}
          />
        )}
      </main>

      {/* Clean Footer (without duplicate top navigation menu) */}
      <footer className="border-t border-[#5C3622]/60 bg-[#26140C] text-[#EAD8BE] xl:px-4">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-3 px-6 py-6 text-xs sm:flex-row sm:px-8">
          <div className="flex items-center gap-3">
            <span className="font-serif-display text-base font-bold text-[#FAF4E8]">MovieBook</span>
            <span aria-hidden="true" className="text-[#8C6239]">&bull;</span>
            <span className="text-[#D9B98A]">Book &bull; Watch &bull; Enjoy.</span>
          </div>

          <p className="text-[#D9B98A]">
            Support: support@moviebook.cinema
          </p>

          <p className="text-[#B89B78]">
            &copy; {new Date().getFullYear()} MovieBook Cinema. All rights reserved.
          </p>
        </div>
      </footer>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />
    </div>
  );
}
