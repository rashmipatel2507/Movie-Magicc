import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Eye,
  Film,
  Image as ImageIcon,
  IndianRupee,
  LayoutDashboard,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Tag,
  Ticket,
  Trash2,
  Upload,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { BookingRecord, Coupon, Movie, SnackCategory, SnackItem } from '../types/cinema';
import { SnackPhoto } from './SnacksSection';

interface AdminDashboardProps {
  authToken: string;
  onMoviesChanged: () => void;
  onCouponsChanged: () => void;
  onSnacksChanged: () => void;
  onBackToSite: () => void;
}

type AdminTab = 'overview' | 'movies' | 'posters' | 'snacks' | 'bookings' | 'customers' | 'coupons';

interface PosterProviderStatus {
  tmdbConfigured: boolean;
  fallbackProvider: string;
  totalMovies: number;
  withPosterCount: number;
  missingCount: number;
}

interface PosterPreviewCandidate {
  posterUrl: string;
  source: 'tmdb' | 'wikipedia';
  matchedTitle: string;
  tmdbId?: string;
}

const SNACK_CATEGORIES: SnackCategory[] = ['Popcorn', 'Beverages', 'Quick Bites', 'Combos'];

interface AdminOverviewData {
  totalMovies: number;
  totalCustomers: number;
  totalBookings: number;
  totalRevenue: number;
  recentBookings: BookingRecord[];
}

interface AdminCustomerRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: 'active' | 'suspended';
  created_at: string;
  booking_count: number;
  total_spent: number;
}

const LANGUAGES = ['Telugu', 'Hindi', 'Tamil', 'Malayalam', 'Kannada', 'English'];
const GENRES = [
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

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  authToken,
  onMoviesChanged,
  onCouponsChanged,
  onSnacksChanged,
  onBackToSite,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [snacks, setSnacks] = useState<SnackItem[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Movie Form Modal
  const [movieModalOpen, setMovieModalOpen] = useState(false);
  const [editingMovie, setEditingMovie] = useState<Movie | null>(null);
  const [mTitle, setMTitle] = useState('');
  const [mLang, setMLang] = useState('Telugu');
  const [mGenres, setMGenres] = useState<string[]>(['Drama']);
  const [mDuration, setMDuration] = useState('2h 20m');
  const [mRating, setMRating] = useState('4.7');
  const [mYear, setMYear] = useState('2026');
  const [mReleaseDate, setMReleaseDate] = useState('2026-12-15');
  const [mStatus, setMStatus] = useState<'now_showing' | 'coming_soon' | 'upcoming_uncertain'>('now_showing');
  const [mTrending, setMTrending] = useState(true);
  const [mTopRated, setMTopRated] = useState(false);
  const [mPopular, setMPopular] = useState(true);
  const [mCert, setMCert] = useState('UA');
  const [mDirector, setMDirector] = useState('');
  const [mSynopsis, setMSynopsis] = useState('');
  const [mPosterUrl, setMPosterUrl] = useState('');
  const [mTrailerUrl, setMTrailerUrl] = useState('');
  const [mBasePrice, setMBasePrice] = useState('240');

  // Coupon Form Modal
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [cCode, setCCode] = useState('');
  const [cTitle, setCTitle] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cType, setCType] = useState<'percent' | 'flat'>('percent');
  const [cValue, setCValue] = useState('20');
  const [cMaxDisc, setCMaxDisc] = useState('150');
  const [cMinAmount, setCMinAmount] = useState('250');
  const [cExpiry, setCExpiry] = useState('2027-12-31');
  const [cMaxUses, setCMaxUses] = useState('1');
  const [cActive, setCActive] = useState(true);

  // Snack Form Modal
  const [snackModalOpen, setSnackModalOpen] = useState(false);
  const [editingSnack, setEditingSnack] = useState<SnackItem | null>(null);
  const [sName, setSName] = useState('');
  const [sCategory, setSCategory] = useState<SnackCategory>('Popcorn');
  const [sDesc, setSDesc] = useState('');
  const [sPrice, setSPrice] = useState('160');
  const [sImageUrl, setSImageUrl] = useState('/src/assets/images/snacks/classic-popcorn.jpg');
  const [sAvailable, setSAvailable] = useState(true);

  // Customer Bookings Drawer
  const [customerHistoryModal, setCustomerHistoryModal] = useState<{
    customer: AdminCustomerRow;
    bookings: BookingRecord[];
  } | null>(null);

  // Poster Management State
  const [posterStatus, setPosterStatus] = useState<PosterProviderStatus | null>(null);
  const [posterFilter, setPosterFilter] = useState<'all' | 'missing'>('all');
  const [posterSyncing, setPosterSyncing] = useState(false);
  const [retryingMovieId, setRetryingMovieId] = useState<string | null>(null);
  const [posterPreviewModal, setPosterPreviewModal] = useState<{
    movie: Movie;
    loading: boolean;
    applying?: boolean;
    candidate?: PosterPreviewCandidate;
    error?: string;
  } | null>(null);
  const [manualPosterModal, setManualPosterModal] = useState<{
    movie: Movie;
    url: string;
    saving: boolean;
  } | null>(null);

  const loadAll = async () => {
    setError('');
    try {
      const [ov, mv, sn, bk, cs, cp, ps] = await Promise.all([
        apiFetch<AdminOverviewData>('/api/admin/overview', { token: authToken }),
        apiFetch<{ movies: Movie[] }>('/api/admin/movies', { token: authToken }),
        apiFetch<{ snacks: SnackItem[] }>('/api/admin/snacks', { token: authToken }),
        apiFetch<{ bookings: BookingRecord[] }>('/api/admin/bookings', { token: authToken }),
        apiFetch<{ customers: AdminCustomerRow[] }>('/api/admin/customers', { token: authToken }),
        apiFetch<{ coupons: Coupon[] }>('/api/admin/coupons', { token: authToken }),
        apiFetch<PosterProviderStatus>('/api/admin/posters/status', { token: authToken }),
      ]);
      setOverview(ov);
      setMovies(mv.movies);
      setSnacks(sn.snacks);
      setBookings(bk.bookings);
      setCustomers(cs.customers);
      setCoupons(cp.coupons);
      setPosterStatus(ps);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin data.');
    }
  };

  useEffect(() => {
    loadAll();
  }, [authToken]);

  const openAddMovie = () => {
    setEditingMovie(null);
    setMTitle('');
    setMLang('Telugu');
    setMGenres(['Action']);
    setMDuration('2h 25m');
    setMRating('4.6');
    setMYear('2026');
    setMReleaseDate('2026-12-15');
    setMStatus('now_showing');
    setMTrending(true);
    setMTopRated(false);
    setMPopular(true);
    setMCert('UA');
    setMDirector('');
    setMSynopsis('');
    setMPosterUrl('');
    setMTrailerUrl('');
    setMBasePrice('240');
    setMovieModalOpen(true);
  };

  const openEditMovie = (m: Movie) => {
    setEditingMovie(m);
    setMTitle(m.title);
    setMLang(m.language);
    setMGenres(m.genres);
    setMDuration(m.duration);
    setMRating(String(m.rating));
    setMYear(String(m.releaseYear));
    setMReleaseDate(m.releaseDate);
    setMStatus(m.status);
    setMTrending(m.isTrending);
    setMTopRated(m.isTopRated);
    setMPopular(m.isPopular);
    setMCert(m.certificate);
    setMDirector(m.director);
    setMSynopsis(m.synopsis);
    setMPosterUrl(m.posterUrl || '');
    setMTrailerUrl(m.trailerUrl || '');
    setMBasePrice(String(m.basePrice));
    setMovieModalOpen(true);
  };

  const handlePosterFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_800_000) {
      setError('Poster image must be smaller than 1.8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setMPosterUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleMovieGenre = (g: string) => {
    setMGenres((prev) =>
      prev.includes(g) ? (prev.length > 1 ? prev.filter((x) => x !== g) : prev) : [...prev, g]
    );
  };

  const handleSaveMovie = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        title: mTitle,
        language: mLang,
        genres: mGenres,
        duration: mDuration,
        rating: Number(mRating),
        releaseYear: Number(mYear),
        releaseDate: mReleaseDate,
        status: mStatus,
        isTrending: mTrending,
        isTopRated: mTopRated,
        isPopular: mPopular,
        certificate: mCert,
        director: mDirector,
        synopsis: mSynopsis,
        posterUrl: mPosterUrl,
        trailerUrl: mTrailerUrl,
        basePrice: Number(mBasePrice),
      };
      if (editingMovie) {
        await apiFetch(`/api/admin/movies/${editingMovie.id}`, {
          method: 'PUT',
          token: authToken,
          body: JSON.stringify(payload),
        });
        setStatusMsg(`Updated "${mTitle}" successfully.`);
      } else {
        await apiFetch('/api/admin/movies', {
          method: 'POST',
          token: authToken,
          body: JSON.stringify(payload),
        });
        setStatusMsg(`Added "${mTitle}" — now visible on the customer website.`);
      }
      setMovieModalOpen(false);
      await loadAll();
      onMoviesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save movie.');
    }
  };

  const handleDeleteMovie = async (m: Movie) => {
    setError('');
    try {
      await apiFetch(`/api/admin/movies/${m.id}`, {
        method: 'DELETE',
        token: authToken,
      });
      setStatusMsg(`Deleted "${m.title}".`);
      await loadAll();
      onMoviesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete movie.');
    }
  };

  const openAddCoupon = () => {
    setEditingCoupon(null);
    setCCode('');
    setCTitle('');
    setCDesc('');
    setCType('percent');
    setCValue('20');
    setCMaxDisc('150');
    setCMinAmount('250');
    setCExpiry('2027-12-31');
    setCMaxUses('1');
    setCActive(true);
    setCouponModalOpen(true);
  };

  const openEditCoupon = (c: Coupon) => {
    setEditingCoupon(c);
    setCCode(c.code);
    setCTitle(c.title);
    setCDesc(c.description);
    setCType(c.discountType);
    setCValue(String(c.discountValue));
    setCMaxDisc(String(c.maxDiscount));
    setCMinAmount(String(c.minAmount));
    setCExpiry(c.expiryDate);
    setCMaxUses(String(c.maxUsesPerUser));
    setCActive(c.isActive !== false);
    setCouponModalOpen(true);
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        code: cCode,
        title: cTitle,
        description: cDesc,
        discountType: cType,
        discountValue: Number(cValue),
        maxDiscount: Number(cMaxDisc),
        minAmount: Number(cMinAmount),
        expiryDate: cExpiry,
        maxUsesPerUser: Number(cMaxUses),
        isActive: cActive,
      };
      if (editingCoupon) {
        await apiFetch(`/api/admin/coupons/${editingCoupon.id}`, {
          method: 'PUT',
          token: authToken,
          body: JSON.stringify(payload),
        });
        setStatusMsg(`Updated coupon ${cCode.toUpperCase()}.`);
      } else {
        await apiFetch('/api/admin/coupons', {
          method: 'POST',
          token: authToken,
          body: JSON.stringify(payload),
        });
        setStatusMsg(`Created coupon ${cCode.toUpperCase()}.`);
      }
      setCouponModalOpen(false);
      await loadAll();
      onCouponsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save coupon.');
    }
  };

  const handleToggleCoupon = async (c: Coupon) => {
    await apiFetch(`/api/admin/coupons/${c.id}`, {
      method: 'PUT',
      token: authToken,
      body: JSON.stringify({ isActive: !c.isActive }),
    });
    await loadAll();
    onCouponsChanged();
  };

  const handleDeleteCoupon = async (id: string) => {
    await apiFetch(`/api/admin/coupons/${id}`, {
      method: 'DELETE',
      token: authToken,
    });
    await loadAll();
    onCouponsChanged();
  };

  const handleToggleCustomerStatus = async (c: AdminCustomerRow) => {
    const next = c.status === 'active' ? 'suspended' : 'active';
    await apiFetch(`/api/admin/customers/${c.id}`, {
      method: 'PATCH',
      token: authToken,
      body: JSON.stringify({ status: next }),
    });
    setStatusMsg(`${c.name} marked ${next}.`);
    await loadAll();
  };

  const handleViewCustomerBookings = async (c: AdminCustomerRow) => {
    const res = await apiFetch<{ bookings: BookingRecord[] }>(`/api/admin/customers/${c.id}/bookings`, {
      token: authToken,
    });
    setCustomerHistoryModal({ customer: c, bookings: res.bookings });
  };

  const handleBookingStatus = async (id: string, bookingStatus: 'confirmed' | 'cancelled') => {
    await apiFetch(`/api/admin/bookings/${id}/status`, {
      method: 'PATCH',
      token: authToken,
      body: JSON.stringify({ bookingStatus }),
    });
    await loadAll();
  };

  const openAddSnack = () => {
    setEditingSnack(null);
    setSName('');
    setSCategory('Popcorn');
    setSDesc('');
    setSPrice('160');
    setSImageUrl('/src/assets/images/snacks/classic-popcorn.jpg');
    setSAvailable(true);
    setSnackModalOpen(true);
  };

  const openEditSnack = (s: SnackItem) => {
    setEditingSnack(s);
    setSName(s.name);
    setSCategory(s.category);
    setSDesc(s.description);
    setSPrice(String(s.price));
    setSImageUrl(s.imageUrl);
    setSAvailable(s.isAvailable);
    setSnackModalOpen(true);
  };

  const handleSnackImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_800_000) {
      setError('Snack image must be smaller than 1.8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveSnack = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        name: sName,
        category: sCategory,
        description: sDesc,
        price: Number(sPrice),
        imageUrl: sImageUrl,
        isAvailable: sAvailable,
      };
      if (editingSnack) {
        await apiFetch(`/api/admin/snacks/${editingSnack.id}`, {
          method: 'PUT',
          token: authToken,
          body: JSON.stringify(payload),
        });
        setStatusMsg(`Updated snack "${sName}" successfully.`);
      } else {
        await apiFetch('/api/admin/snacks', {
          method: 'POST',
          token: authToken,
          body: JSON.stringify(payload),
        });
        setStatusMsg(`Added "${sName}" to Snacks & Beverages.`);
      }
      setSnackModalOpen(false);
      await loadAll();
      onSnacksChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save snack item.');
    }
  };

  const handleToggleSnackAvailability = async (s: SnackItem) => {
    setError('');
    try {
      await apiFetch(`/api/admin/snacks/${s.id}`, {
        method: 'PUT',
        token: authToken,
        body: JSON.stringify({ isAvailable: !s.isAvailable }),
      });
      setStatusMsg(`"${s.name}" marked ${!s.isAvailable ? 'Available' : 'Unavailable'}.`);
      await loadAll();
      onSnacksChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update snack availability.');
    }
  };

  const handleDeleteSnack = async (s: SnackItem) => {
    setError('');
    try {
      await apiFetch(`/api/admin/snacks/${s.id}`, {
        method: 'DELETE',
        token: authToken,
      });
      setStatusMsg(`Deleted "${s.name}".`);
      await loadAll();
      onSnacksChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete snack item.');
    }
  };

  // --- POSTER MANAGEMENT HANDLERS ---
  const handleSyncAllPosters = async (force: boolean) => {
    setError('');
    setPosterSyncing(true);
    try {
      const res = await apiFetch<{
        total: number;
        updated: number;
        skipped: number;
        failed: number;
      }>('/api/admin/posters/sync', {
        method: 'POST',
        token: authToken,
        body: JSON.stringify({ force }),
      });
      setStatusMsg(
        `Poster sync complete (${res.total} movies): ${res.updated} updated, ${res.skipped} already verified, ${res.failed} failed.`
      );
      await loadAll();
      onMoviesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Poster synchronization failed.');
    } finally {
      setPosterSyncing(false);
    }
  };

  const handleFetchAndPreviewPoster = async (movie: Movie) => {
    setError('');
    setPosterPreviewModal({ movie, loading: true });
    try {
      const res = await apiFetch<{ candidate: PosterPreviewCandidate }>(
        `/api/admin/posters/${movie.id}/fetch`,
        {
          method: 'POST',
          token: authToken,
          body: JSON.stringify({ apply: false }),
        }
      );
      setPosterPreviewModal({
        movie,
        loading: false,
        candidate: res.candidate,
      });
    } catch (err) {
      setPosterPreviewModal({
        movie,
        loading: false,
        error: err instanceof Error ? err.message : 'Could not find a verified poster match.',
      });
    }
  };

  const handleApplyPreviewedPoster = async () => {
    if (!posterPreviewModal) return;
    const targetMovie = posterPreviewModal.movie;
    setPosterPreviewModal((prev) => (prev ? { ...prev, applying: true } : null));
    try {
      await apiFetch(`/api/admin/posters/${targetMovie.id}/fetch`, {
        method: 'POST',
        token: authToken,
        body: JSON.stringify({ apply: true }),
      });
      setStatusMsg(`Applied verified poster for "${targetMovie.title}".`);
      setPosterPreviewModal(null);
      await loadAll();
      onMoviesChanged();
    } catch (err) {
      setPosterPreviewModal((prev) =>
        prev
          ? {
              ...prev,
              applying: false,
              error: err instanceof Error ? err.message : 'Failed to apply poster.',
            }
          : null
      );
    }
  };

  const handleQuickRetryPoster = async (movie: Movie) => {
    setError('');
    setRetryingMovieId(movie.id);
    try {
      await apiFetch(`/api/admin/posters/${movie.id}/fetch`, {
        method: 'POST',
        token: authToken,
        body: JSON.stringify({ apply: true }),
      });
      setStatusMsg(`Synced poster for "${movie.title}".`);
      await loadAll();
      onMoviesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to sync poster for "${movie.title}".`);
    } finally {
      setRetryingMovieId(null);
    }
  };

  const handleManualPosterFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_800_000) {
      setError('Poster image must be smaller than 1.8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setManualPosterModal((prev) => (prev ? { ...prev, url: reader.result as string } : null));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveManualPoster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualPosterModal) return;
    setError('');
    setManualPosterModal((prev) => (prev ? { ...prev, saving: true } : null));
    try {
      await apiFetch(`/api/admin/posters/${manualPosterModal.movie.id}`, {
        method: 'PUT',
        token: authToken,
        body: JSON.stringify({ posterUrl: manualPosterModal.url }),
      });
      setStatusMsg(`Updated poster for "${manualPosterModal.movie.title}".`);
      setManualPosterModal(null);
      await loadAll();
      onMoviesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update movie poster.');
      setManualPosterModal((prev) => (prev ? { ...prev, saving: false } : null));
    }
  };

  return (
    <section className="mx-auto max-w-[1280px] px-4 py-8 sm:px-8">
      {/* Top Admin Header Banner */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#26140C] p-6 text-[#FAF4E8] shadow-lg">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#C88A3B] text-[#24120B]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold tracking-widest text-[#DFB16B] uppercase">
              Authorized Administrator Control
            </p>
            <h1 className="font-serif-display text-2xl font-bold sm:text-3xl">
              MovieBook Admin Dashboard
            </h1>
          </div>
        </div>
        <button
          type="button"
          onClick={onBackToSite}
          className="rounded-full border border-[#C88A3B] px-5 py-2 text-xs font-semibold text-[#DFB16B] transition-colors hover:bg-[#3A2014]"
        >
          View Customer Storefront
        </button>
      </div>

      {/* Admin Navigation Tabs */}
      <div className="mb-6 flex flex-wrap gap-2 rounded-2xl border border-[#D8C19F] bg-[#EFE2CA] p-2">
        {(
          [
            { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
            { id: 'movies', label: 'Movie Management', icon: Film },
            { id: 'posters', label: 'Poster Management', icon: ImageIcon },
            { id: 'snacks', label: 'Snacks & Beverages', icon: UtensilsCrossed },
            { id: 'bookings', label: 'Booking Management', icon: Ticket },
            { id: 'customers', label: 'Customer Management', icon: Users },
            { id: 'coupons', label: 'Coupon Management', icon: Tag },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all sm:text-sm ${
                active
                  ? 'bg-[#3A2014] text-[#DFB16B] shadow-sm'
                  : 'text-[#4A2E20] hover:bg-[#E4D1B0]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
              {item.id === 'posters' && posterStatus && posterStatus.missingCount > 0 && (
                <span className="rounded-full bg-[#B44A2B] px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {posterStatus.missingCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="mb-5 rounded-xl border border-[#B44A2B]/40 bg-[#FBEAE3] px-4 py-3 text-sm text-[#7D2812]">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-[#C88A3B] bg-[#FAF4E8] px-4 py-3 text-sm font-medium text-[#3A2014]">
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg('')} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: Overview */}
      {tab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#8C521E] uppercase">
                <span>Total Movies</span>
                <Film className="h-4 w-4" />
              </div>
              <p className="font-mono-ticket mt-2 text-3xl font-bold text-[#2C1810]">
                {overview.totalMovies}
              </p>
            </div>
            <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#8C521E] uppercase">
                <span>Total Customers</span>
                <Users className="h-4 w-4" />
              </div>
              <p className="font-mono-ticket mt-2 text-3xl font-bold text-[#2C1810]">
                {overview.totalCustomers}
              </p>
            </div>
            <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#8C521E] uppercase">
                <span>Total Bookings</span>
                <Ticket className="h-4 w-4" />
              </div>
              <p className="font-mono-ticket mt-2 text-3xl font-bold text-[#2C1810]">
                {overview.totalBookings}
              </p>
            </div>
            <div className="rounded-2xl border border-[#C88A3B] bg-[#3A2014] p-5 text-[#FAF4E8] shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#DFB16B] uppercase">
                <span>Total Revenue</span>
                <IndianRupee className="h-4 w-4" />
              </div>
              <p className="font-mono-ticket mt-2 text-3xl font-bold text-[#DFB16B]">
                ₹{overview.totalRevenue.toFixed(2)}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-6 shadow-sm">
            <h2 className="font-serif-display mb-4 text-xl font-bold text-[#2C1810]">
              Recent Bookings
            </h2>
            {overview.recentBookings.length === 0 ? (
              <p className="text-sm text-[#6B4A35]">No bookings recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="border-b border-[#D8C19F] text-[#7A4B2A]">
                    <tr>
                      <th className="py-2.5 pr-4">Booking ID</th>
                      <th className="py-2.5 pr-4">Customer</th>
                      <th className="py-2.5 pr-4">Movie</th>
                      <th className="py-2.5 pr-4">Seats</th>
                      <th className="py-2.5 pr-4">Amount</th>
                      <th className="py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EBDCBE]">
                    {overview.recentBookings.map((b) => (
                      <tr key={b.id}>
                        <td className="font-mono-ticket py-3 pr-4 font-bold text-[#8C521E]">{b.booking_ref}</td>
                        <td className="py-3 pr-4">{b.guest_name}</td>
                        <td className="py-3 pr-4 font-semibold">{b.movie_title}</td>
                        <td className="font-mono-ticket py-3 pr-4">{b.seats.join(', ')}</td>
                        <td className="font-mono-ticket py-3 pr-4 font-bold">₹{Number(b.final_amount).toFixed(2)}</td>
                        <td className="py-3 uppercase">{b.booking_status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2A: Poster Management */}
      {tab === 'posters' && (
        <div className="space-y-6">
          {/* Status Overview Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-4 shadow-sm">
              <p className="text-xs font-semibold text-[#8C521E] uppercase">Total Movies</p>
              <p className="font-mono-ticket mt-1 text-2xl font-bold text-[#2C1810]">
                {posterStatus?.totalMovies ?? movies.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-4 shadow-sm">
              <p className="text-xs font-semibold text-[#8C521E] uppercase">Active Posters</p>
              <p className="font-mono-ticket mt-1 text-2xl font-bold text-[#2E5E36]">
                {posterStatus?.withPosterCount ?? movies.filter((m) => Boolean(m.posterUrl)).length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-4 shadow-sm">
              <p className="text-xs font-semibold text-[#8C521E] uppercase">Missing Posters</p>
              <p className="font-mono-ticket mt-1 text-2xl font-bold text-[#9E361E]">
                {posterStatus?.missingCount ?? movies.filter((m) => !m.posterUrl).length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#C88A3B] bg-[#3A2014] p-4 text-[#FAF4E8] shadow-sm">
              <p className="text-xs font-semibold text-[#DFB16B] uppercase">Poster Database</p>
              <p className="mt-1 text-sm font-bold text-[#FAF4E8]">
                {posterStatus?.tmdbConfigured
                  ? 'TMDB API v3 (w500) Active'
                  : posterStatus?.fallbackProvider || 'Wikipedia & Wikimedia Film Index'}
              </p>
              {!posterStatus?.tmdbConfigured && (
                <p className="mt-1 text-[11px] text-[#EAD8BE]/80">
                  Set TMDB_API_KEY or TMDB_READ_TOKEN in environment to prioritize TMDB w500 posters.
                </p>
              )}
            </div>
          </div>

          {/* Poster Management Table & Controls */}
          <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-6 shadow-sm">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif-display text-2xl font-bold text-[#2C1810]">
                  Movie Poster Synchronization
                </h2>
                <p className="text-xs text-[#6B4A35]">
                  Fetch verified theatrical posters by title, year, and language, preview candidates, or upload custom artwork.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl border border-[#D8C19F] bg-[#EFE2CA] p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setPosterFilter('all')}
                    className={`rounded-lg px-3 py-1.5 transition-colors ${
                      posterFilter === 'all' ? 'bg-[#3A2014] text-[#DFB16B]' : 'text-[#4A2E20]'
                    }`}
                  >
                    All ({movies.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPosterFilter('missing')}
                    className={`rounded-lg px-3 py-1.5 transition-colors ${
                      posterFilter === 'missing' ? 'bg-[#3A2014] text-[#DFB16B]' : 'text-[#4A2E20]'
                    }`}
                  >
                    Missing ({movies.filter((m) => !m.posterUrl).length})
                  </button>
                </div>

                <button
                  type="button"
                  disabled={posterSyncing}
                  onClick={() => handleSyncAllPosters(false)}
                  className="inline-flex items-center gap-2 rounded-full bg-[#3A2014] px-4 py-2 text-xs font-semibold text-[#FAF4E8] transition-colors hover:bg-[#C88A3B] hover:text-[#24120B] disabled:opacity-60"
                >
                  {posterSyncing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>Auto-Fetch Missing</span>
                </button>

                <button
                  type="button"
                  disabled={posterSyncing}
                  onClick={() => handleSyncAllPosters(true)}
                  className="inline-flex items-center gap-2 rounded-full border border-[#8C521E] bg-[#EFE2CA] px-4 py-2 text-xs font-semibold text-[#3A2014] transition-colors hover:bg-[#E4CFAF] disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${posterSyncing ? 'animate-spin' : ''}`} />
                  <span>Re-sync All Posters</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-[#D8C19F] text-[#7A4B2A]">
                  <tr>
                    <th className="py-2.5 pr-4">Poster</th>
                    <th className="py-2.5 pr-4">Movie</th>
                    <th className="py-2.5 pr-4">Source</th>
                    <th className="py-2.5 pr-4">Last Synced</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBDCBE]">
                  {movies
                    .filter((m) => (posterFilter === 'missing' ? !m.posterUrl : true))
                    .map((m) => {
                      const isRetrying = retryingMovieId === m.id;
                      return (
                        <tr key={m.id}>
                          <td className="py-3 pr-4">
                            <div className="h-16 w-12 overflow-hidden rounded-lg border border-[#D8C19F] bg-[#24120B]">
                              {m.posterUrl ? (
                                <img
                                  src={m.posterUrl}
                                  alt={m.title}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-[#DFB16B]">
                                  <AlertCircle className="h-4 w-4" />
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="py-3 pr-4">
                            <div className="font-bold text-[#2C1810]">{m.title}</div>
                            <div className="text-[11px] text-[#6B4A35]">
                              {m.language} &middot; {m.releaseYear}
                              {m.director ? ` · Dir. ${m.director}` : ''}
                            </div>
                          </td>
                          <td className="py-3 pr-4">
                            {m.posterUrl ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#E5D3B3] px-2.5 py-0.5 text-[11px] font-semibold text-[#3A2014] uppercase">
                                <CheckCircle2 className="h-3 w-3 text-[#2E5E36]" />
                                {m.posterSource || 'Verified'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#FBEAE3] px-2.5 py-0.5 text-[11px] font-semibold text-[#8C2F1B] uppercase">
                                <AlertCircle className="h-3 w-3" />
                                Missing
                              </span>
                            )}
                          </td>
                          <td className="font-mono-ticket py-3 pr-4 text-[11px] text-[#6B4A35]">
                            {m.posterSyncedAt
                              ? new Date(m.posterSyncedAt).toLocaleDateString()
                              : '—'}
                          </td>
                          <td className="py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleFetchAndPreviewPoster(m)}
                              className="mr-2 inline-flex items-center gap-1 rounded-lg border border-[#C88A3B] px-2.5 py-1 text-xs font-semibold text-[#3A2014] hover:bg-[#EFE2CA]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Fetch &amp; Preview</span>
                            </button>
                            <button
                              type="button"
                              disabled={isRetrying}
                              onClick={() => handleQuickRetryPoster(m)}
                              className="mr-2 inline-flex items-center gap-1 rounded-lg border border-[#8C521E] px-2.5 py-1 text-xs font-semibold text-[#3A2014] hover:bg-[#EFE2CA] disabled:opacity-60"
                            >
                              <RefreshCw className={`h-3.5 w-3.5 ${isRetrying ? 'animate-spin' : ''}`} />
                              <span>{m.posterUrl ? 'Retry Sync' : 'Auto-Fetch'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setManualPosterModal({
                                  movie: m,
                                  url: m.posterUrl || '',
                                  saving: false,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#3A2014] px-2.5 py-1 text-xs font-semibold text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]"
                            >
                              <Upload className="h-3.5 w-3.5" />
                              <span>Upload / Replace</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Movie Management */}
      {tab === 'movies' && (
        <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif-display text-2xl font-bold text-[#2C1810]">
                Movie Catalog ({movies.length})
              </h2>
              <p className="text-xs text-[#6B4A35]">
                Added, edited, or deleted movies reflect immediately on the customer homepage.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddMovie}
              className="inline-flex items-center gap-2 rounded-full bg-[#3A2014] px-5 py-2.5 text-xs font-semibold text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]"
            >
              <Plus className="h-4 w-4" />
              <span>Add New Movie</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-[#D8C19F] text-[#7A4B2A]">
                <tr>
                  <th className="py-2.5 pr-4">Title</th>
                  <th className="py-2.5 pr-4">Language</th>
                  <th className="py-2.5 pr-4">Genres</th>
                  <th className="py-2.5 pr-4">Rating</th>
                  <th className="py-2.5 pr-4">Price</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBDCBE]">
                {movies.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 pr-4 font-bold text-[#2C1810]">{m.title}</td>
                    <td className="py-3 pr-4">{m.language}</td>
                    <td className="py-3 pr-4 text-xs text-[#6B4A35]">{m.genres.join(', ')}</td>
                    <td className="font-mono-ticket py-3 pr-4">{m.rating.toFixed(1)}</td>
                    <td className="font-mono-ticket py-3 pr-4">₹{m.basePrice}</td>
                    <td className="py-3 pr-4 text-xs font-semibold">
                      {m.status === 'now_showing'
                        ? 'Now Showing'
                        : m.status === 'coming_soon'
                          ? 'Coming Soon'
                          : 'Upcoming TBA'}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditMovie(m)}
                        className="mr-2 inline-flex items-center gap-1 rounded-lg border border-[#C88A3B] px-2.5 py-1 text-xs font-semibold text-[#3A2014] hover:bg-[#EFE2CA]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMovie(m)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#A84A2D]/40 px-2.5 py-1 text-xs font-semibold text-[#8C2F1B] hover:bg-[#FBEAE3]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2B: Snacks & Beverages Management */}
      {tab === 'snacks' && (
        <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif-display text-2xl font-bold text-[#2C1810]">
                Snacks &amp; Beverages Catalog ({snacks.length})
              </h2>
              <p className="text-xs text-[#6B4A35]">
                Add, edit, price, upload photography, or toggle availability for cinema snacks and combos.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddSnack}
              className="inline-flex items-center gap-2 rounded-full bg-[#3A2014] px-5 py-2.5 text-xs font-semibold text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]"
            >
              <Plus className="h-4 w-4" />
              <span>Add New Snack</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-[#D8C19F] text-[#7A4B2A]">
                <tr>
                  <th className="py-2.5 pr-4">Photo</th>
                  <th className="py-2.5 pr-4">Product Name</th>
                  <th className="py-2.5 pr-4">Category</th>
                  <th className="py-2.5 pr-4">Price</th>
                  <th className="py-2.5 pr-4">Availability</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBDCBE]">
                {snacks.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-4">
                      <div className="h-12 w-16 overflow-hidden rounded-lg border border-[#D8C19F]">
                        <SnackPhoto imageUrl={s.imageUrl} name={s.name} category={s.category} />
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="font-bold text-[#2C1810]">{s.name}</div>
                      <div className="line-clamp-1 max-w-xs text-[11px] text-[#6B4A35]">{s.description}</div>
                    </td>
                    <td className="py-3 pr-4">{s.category}</td>
                    <td className="font-mono-ticket py-3 pr-4 font-bold">₹{s.price}</td>
                    <td className="py-3 pr-4">
                      <button
                        type="button"
                        onClick={() => handleToggleSnackAvailability(s)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          s.isAvailable
                            ? 'bg-[#E5D3B3] text-[#3A2014]'
                            : 'bg-[#F3DFD7] text-[#8C2F1B]'
                        }`}
                      >
                        {s.isAvailable ? 'Available' : 'Out of Stock'}
                      </button>
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditSnack(s)}
                        className="mr-2 inline-flex items-center gap-1 rounded-lg border border-[#C88A3B] px-2.5 py-1 text-xs font-semibold text-[#3A2014] hover:bg-[#EFE2CA]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSnack(s)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#A84A2D]/40 px-2.5 py-1 text-xs font-semibold text-[#8C2F1B] hover:bg-[#FBEAE3]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Booking Management */}
      {tab === 'bookings' && (
        <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-6 shadow-sm">
          <h2 className="font-serif-display mb-4 text-2xl font-bold text-[#2C1810]">
            All Customer Bookings ({bookings.length})
          </h2>
          {bookings.length === 0 ? (
            <p className="text-sm text-[#6B4A35]">No customer bookings yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D8C19F] text-[#7A4B2A]">
                  <tr>
                    <th className="py-2.5 pr-3">Booking ID</th>
                    <th className="py-2.5 pr-3">Customer</th>
                    <th className="py-2.5 pr-3">Movie</th>
                    <th className="py-2.5 pr-3">Theatre &amp; Showtime</th>
                    <th className="py-2.5 pr-3">Seats</th>
                    <th className="py-2.5 pr-3">Total</th>
                    <th className="py-2.5 pr-3">Payment</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBDCBE]">
                  {bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="font-mono-ticket py-3 pr-3 font-bold text-[#8C521E]">{b.booking_ref}</td>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-[#2C1810]">{b.guest_name}</div>
                        <div className="text-[11px] text-[#6B4A35]">{b.guest_email}</div>
                      </td>
                      <td className="py-3 pr-3 font-semibold">{b.movie_title}</td>
                      <td className="py-3 pr-3">
                        <div>{b.theatre_name}</div>
                        <div className="text-[11px] text-[#6B4A35]">{b.date_label} · {b.showtime_time}</div>
                      </td>
                      <td className="font-mono-ticket py-3 pr-3">{b.seats.join(', ')}</td>
                      <td className="font-mono-ticket py-3 pr-3 font-bold">₹{Number(b.final_amount).toFixed(2)}</td>
                      <td className="py-3 pr-3 uppercase">{b.payment_status}</td>
                      <td className="py-3 pr-3 uppercase font-semibold">{b.booking_status}</td>
                      <td className="py-3 text-right">
                        {b.booking_status === 'confirmed' ? (
                          <button
                            type="button"
                            onClick={() => handleBookingStatus(b.id, 'cancelled')}
                            className="rounded-lg border border-[#A84A2D]/40 px-2.5 py-1 font-semibold text-[#8C2F1B] hover:bg-[#FBEAE3]"
                          >
                            Cancel
                          </button>
                        ) : (
                          <span className="text-[#7A563E]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Customer Management */}
      {tab === 'customers' && (
        <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-6 shadow-sm">
          <h2 className="font-serif-display mb-4 text-2xl font-bold text-[#2C1810]">
            Registered Customers ({customers.length})
          </h2>
          {customers.length === 0 ? (
            <p className="text-sm text-[#6B4A35]">No registered customers yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-[#D8C19F] text-[#7A4B2A]">
                  <tr>
                    <th className="py-2.5 pr-4">Name</th>
                    <th className="py-2.5 pr-4">Email</th>
                    <th className="py-2.5 pr-4">Phone</th>
                    <th className="py-2.5 pr-4">Bookings</th>
                    <th className="py-2.5 pr-4">Total Spent</th>
                    <th className="py-2.5 pr-4">Account</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBDCBE]">
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 pr-4 font-bold text-[#2C1810]">{c.name}</td>
                      <td className="py-3 pr-4">{c.email}</td>
                      <td className="py-3 pr-4">{c.phone || '—'}</td>
                      <td className="font-mono-ticket py-3 pr-4">{c.booking_count}</td>
                      <td className="font-mono-ticket py-3 pr-4">₹{Number(c.total_spent).toFixed(2)}</td>
                      <td className="py-3 pr-4 uppercase font-semibold">{c.status}</td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleViewCustomerBookings(c)}
                          className="mr-2 rounded-lg border border-[#C88A3B] px-2.5 py-1 text-xs font-semibold text-[#3A2014] hover:bg-[#EFE2CA]"
                        >
                          History
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleCustomerStatus(c)}
                          className="rounded-lg border border-[#3A2014] px-2.5 py-1 text-xs font-semibold text-[#3A2014] hover:bg-[#EFE2CA]"
                        >
                          {c.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: Coupon Management */}
      {tab === 'coupons' && (
        <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif-display text-2xl font-bold text-[#2C1810]">
                Coupon &amp; Discount Rules
              </h2>
              <p className="text-xs text-[#6B4A35]">Create, edit, or deactivate server-validated promo codes.</p>
            </div>
            <button
              type="button"
              onClick={openAddCoupon}
              className="inline-flex items-center gap-2 rounded-full bg-[#3A2014] px-5 py-2.5 text-xs font-semibold text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]"
            >
              <Plus className="h-4 w-4" />
              <span>Create Coupon</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-[#D8C19F] text-[#7A4B2A]">
                <tr>
                  <th className="py-2.5 pr-4">Code</th>
                  <th className="py-2.5 pr-4">Discount</th>
                  <th className="py-2.5 pr-4">Min Booking</th>
                  <th className="py-2.5 pr-4">Expiry</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBDCBE]">
                {coupons.map((c) => (
                  <tr key={c.id}>
                    <td className="font-mono-ticket py-3 pr-4 font-bold text-[#8C521E]">{c.code}</td>
                    <td className="py-3 pr-4">
                      {c.discountType === 'percent'
                        ? `${c.discountValue}% (max ₹${c.maxDiscount})`
                        : `Flat ₹${c.discountValue}`}
                    </td>
                    <td className="font-mono-ticket py-3 pr-4">₹{c.minAmount}</td>
                    <td className="font-mono-ticket py-3 pr-4">{c.expiryDate}</td>
                    <td className="py-3 pr-4 font-semibold">
                      {c.isActive ? 'Active' : 'Inactive'}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditCoupon(c)}
                        className="mr-2 rounded-lg border border-[#C88A3B] px-2.5 py-1 text-xs font-semibold text-[#3A2014] hover:bg-[#EFE2CA]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleCoupon(c)}
                        className="mr-2 rounded-lg border border-[#3A2014] px-2.5 py-1 text-xs font-semibold text-[#3A2014] hover:bg-[#EFE2CA]"
                      >
                        {c.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCoupon(c.id)}
                        className="rounded-lg border border-[#A84A2D]/40 px-2.5 py-1 text-xs font-semibold text-[#8C2F1B] hover:bg-[#FBEAE3]"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Movie Modal */}
      {movieModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#190C06]/75 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#C88A3B] bg-[#FAF4E8] shadow-2xl">
            <div className="flex items-center justify-between bg-[#26140C] px-6 py-4 text-[#FAF4E8]">
              <h3 className="font-serif-display text-xl font-bold">
                {editingMovie ? `Edit ${editingMovie.title}` : 'Add New Movie'}
              </h3>
              <button type="button" onClick={() => setMovieModalOpen(false)} className="rounded-full p-1 hover:bg-[#3F2316]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveMovie} className="space-y-4 p-6 text-xs sm:text-sm">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Movie Title</label>
                  <input type="text" required value={mTitle} onChange={(e) => setMTitle(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
                </div>
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Language</label>
                  <select value={mLang} onChange={(e) => setMLang(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]">
                    {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Duration</label>
                  <input type="text" required value={mDuration} onChange={(e) => setMDuration(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
                </div>
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Rating (1.0 - 5.0)</label>
                  <input type="number" step="0.1" min="1" max="5" required value={mRating} onChange={(e) => setMRating(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
                </div>
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Release Year</label>
                  <input type="number" required value={mYear} onChange={(e) => setMYear(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
                </div>
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Release Date</label>
                  <input type="text" required value={mReleaseDate} onChange={(e) => setMReleaseDate(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
                </div>
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Status</label>
                  <select value={mStatus} onChange={(e) => setMStatus(e.target.value as 'now_showing' | 'coming_soon' | 'upcoming_uncertain')} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]">
                    <option value="now_showing">Now Showing (Bookable)</option>
                    <option value="coming_soon">Coming Soon</option>
                    <option value="upcoming_uncertain">Upcoming — Release TBA</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Base Ticket Price (₹)</label>
                  <input type="number" min="100" required value={mBasePrice} onChange={(e) => setMBasePrice(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
                </div>
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Director</label>
                  <input type="text" value={mDirector} onChange={(e) => setMDirector(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
                </div>
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Certificate</label>
                  <input type="text" value={mCert} onChange={(e) => setMCert(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#4A2E20]">Genres</label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {GENRES.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => toggleMovieGenre(g)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        mGenres.includes(g)
                          ? 'bg-[#3A2014] text-[#DFB16B]'
                          : 'border border-[#D8C19F] bg-[#F5EBD9] text-[#4A2E20]'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-xs font-semibold text-[#4A2E20]">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={mTrending} onChange={(e) => setMTrending(e.target.checked)} />
                  <span>Trending</span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={mTopRated} onChange={(e) => setMTopRated(e.target.checked)} />
                  <span>Top Rated</span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={mPopular} onChange={(e) => setMPopular(e.target.checked)} />
                  <span>Popular</span>
                </label>
              </div>

              <div>
                <label className="block font-semibold text-[#4A2E20]">Poster Upload or HTTPS URL</label>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <input type="text" value={mPosterUrl} onChange={(e) => setMPosterUrl(e.target.value)} placeholder="https://... or upload image" className="flex-1 rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#8C521E] bg-[#EFE2CA] px-3 py-2 text-xs font-semibold text-[#3A2014]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload Poster</span>
                    <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePosterFileUpload} className="hidden" />
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#4A2E20]">Trailer URL (YouTube / HTTPS)</label>
                <input type="url" value={mTrailerUrl} onChange={(e) => setMTrailerUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=..." className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
              </div>

              <div>
                <label className="block font-semibold text-[#4A2E20]">Description / Synopsis</label>
                <textarea rows={3} required value={mSynopsis} onChange={(e) => setMSynopsis(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setMovieModalOpen(false)} className="rounded-full border border-[#8C521E] px-5 py-2 text-xs font-semibold text-[#3A2014]">Cancel</button>
                <button type="submit" className="rounded-full bg-[#3A2014] px-6 py-2 text-xs font-bold text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]">
                  {editingMovie ? 'Save Changes' : 'Publish Movie'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Coupon Modal */}
      {couponModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#190C06]/75 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-[#C88A3B] bg-[#FAF4E8] shadow-2xl">
            <div className="flex items-center justify-between bg-[#26140C] px-6 py-4 text-[#FAF4E8]">
              <h3 className="font-serif-display text-xl font-bold">
                {editingCoupon ? `Edit Coupon ${editingCoupon.code}` : 'Create Coupon'}
              </h3>
              <button type="button" onClick={() => setCouponModalOpen(false)} className="rounded-full p-1 hover:bg-[#3F2316]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCoupon} className="space-y-3.5 p-6 text-xs sm:text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Coupon Code</label>
                  <input type="text" required value={cCode} onChange={(e) => setCCode(e.target.value.toUpperCase())} placeholder="CINEMA25" className="font-mono-ticket mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
                </div>
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Discount Type</label>
                  <select value={cType} onChange={(e) => setCType(e.target.value as 'percent' | 'flat')} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]">
                    <option value="percent">Percentage (%)</option>
                    <option value="flat">Flat Amount (₹)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#4A2E20]">Title</label>
                <input type="text" required value={cTitle} onChange={(e) => setCTitle(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
              </div>
              <div>
                <label className="block font-semibold text-[#4A2E20]">Description</label>
                <input type="text" value={cDesc} onChange={(e) => setCDesc(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Value</label>
                  <input type="number" required min="1" value={cValue} onChange={(e) => setCValue(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
                </div>
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Max Off (₹)</label>
                  <input type="number" min="0" value={cMaxDisc} onChange={(e) => setCMaxDisc(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
                </div>
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Min Order (₹)</label>
                  <input type="number" min="0" value={cMinAmount} onChange={(e) => setCMinAmount(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
                </div>
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Uses / User</label>
                  <input type="number" min="1" value={cMaxUses} onChange={(e) => setCMaxUses(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Expiry Date</label>
                  <input type="date" required value={cExpiry} onChange={(e) => setCExpiry(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]" />
                </div>
                <label className="mt-5 flex items-center gap-2 font-semibold text-[#4A2E20]">
                  <input type="checkbox" checked={cActive} onChange={(e) => setCActive(e.target.checked)} />
                  <span>Coupon Active</span>
                </label>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setCouponModalOpen(false)} className="rounded-full border border-[#8C521E] px-5 py-2 text-xs font-semibold text-[#3A2014]">Cancel</button>
                <button type="submit" className="rounded-full bg-[#3A2014] px-6 py-2 text-xs font-bold text-[#FAF4E8]">Save Coupon</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Snack Modal */}
      {snackModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#190C06]/75 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#C88A3B] bg-[#FAF4E8] shadow-2xl">
            <div className="flex items-center justify-between bg-[#26140C] px-6 py-4 text-[#FAF4E8]">
              <h3 className="font-serif-display text-xl font-bold">
                {editingSnack ? `Edit ${editingSnack.name}` : 'Add Snack Product'}
              </h3>
              <button type="button" onClick={() => setSnackModalOpen(false)} className="rounded-full p-1 hover:bg-[#3F2316]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveSnack} className="space-y-4 p-6 text-xs sm:text-sm">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Product Name</label>
                  <input
                    type="text"
                    required
                    value={sName}
                    onChange={(e) => setSName(e.target.value)}
                    placeholder="Gourmet Caramel Popcorn"
                    className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Category</label>
                  <select
                    value={sCategory}
                    onChange={(e) => setSCategory(e.target.value as SnackCategory)}
                    className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]"
                  >
                    {SNACK_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-center">
                <div>
                  <label className="block font-semibold text-[#4A2E20]">Price (₹)</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={sPrice}
                    onChange={(e) => setSPrice(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]"
                  />
                </div>
                <label className="mt-5 flex items-center gap-2 font-semibold text-[#4A2E20]">
                  <input
                    type="checkbox"
                    checked={sAvailable}
                    onChange={(e) => setSAvailable(e.target.checked)}
                  />
                  <span>Available for Customers</span>
                </label>
              </div>

              <div>
                <label className="block font-semibold text-[#4A2E20]">Short Description</label>
                <textarea
                  rows={2}
                  required
                  value={sDesc}
                  onChange={(e) => setSDesc(e.target.value)}
                  placeholder="Describe flavor, portion size, or pairing..."
                  className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#4A2E20]">Product Photograph URL or Upload</label>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    required
                    value={sImageUrl}
                    onChange={(e) => setSImageUrl(e.target.value)}
                    placeholder="https://... or /src/assets/images/snacks/..."
                    className="flex-1 rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]"
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#8C521E] bg-[#EFE2CA] px-3 py-2 text-xs font-semibold text-[#3A2014]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload Photo</span>
                    <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleSnackImageUpload} className="hidden" />
                  </label>
                </div>
                {sImageUrl && (
                  <div className="mt-3 h-28 w-40 overflow-hidden rounded-xl border border-[#D8C19F]">
                    <SnackPhoto imageUrl={sImageUrl} name={sName || 'Snack Preview'} category={sCategory} />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSnackModalOpen(false)}
                  className="rounded-full border border-[#8C521E] px-5 py-2 text-xs font-semibold text-[#3A2014]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-[#3A2014] px-6 py-2 text-xs font-bold text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]"
                >
                  {editingSnack ? 'Save Changes' : 'Add Snack'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Bookings History Modal */}
      {customerHistoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#190C06]/75 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#C88A3B] bg-[#FAF4E8] shadow-2xl">
            <div className="flex items-center justify-between bg-[#26140C] px-6 py-4 text-[#FAF4E8]">
              <div>
                <h3 className="font-serif-display text-lg font-bold">{customerHistoryModal.customer.name}</h3>
                <p className="text-xs text-[#DFB16B]">{customerHistoryModal.customer.email}</p>
              </div>
              <button type="button" onClick={() => setCustomerHistoryModal(null)} className="rounded-full p-1 hover:bg-[#3F2316]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6">
              {customerHistoryModal.bookings.length === 0 ? (
                <p className="text-sm text-[#5B3C2B]">This customer has no confirmed bookings yet.</p>
              ) : (
                <div className="space-y-3">
                  {customerHistoryModal.bookings.map((b) => (
                    <div key={b.id} className="rounded-xl border border-[#D8C19F] bg-[#F5EBD9] p-3.5 text-xs">
                      <div className="flex justify-between font-bold text-[#2C1810]">
                        <span>{b.booking_ref} &middot; {b.movie_title}</span>
                        <span>₹{Number(b.final_amount).toFixed(2)}</span>
                      </div>
                      <p className="mt-1 text-[#5B3C2B]">
                        {b.theatre_name} &middot; {b.date_label} {b.showtime_time} &middot; Seats: {b.seats.join(', ')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Poster Fetch & Preview Modal */}
      {posterPreviewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#190C06]/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-[#C88A3B] bg-[#FAF4E8] shadow-2xl">
            <div className="flex items-center justify-between bg-[#26140C] px-6 py-4 text-[#FAF4E8]">
              <div>
                <h3 className="font-serif-display text-xl font-bold">
                  Poster Preview — {posterPreviewModal.movie.title}
                </h3>
                <p className="text-xs text-[#DFB16B]">
                  {posterPreviewModal.movie.language} &middot; {posterPreviewModal.movie.releaseYear}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPosterPreviewModal(null)}
                className="rounded-full p-1 hover:bg-[#3F2316]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6">
              {posterPreviewModal.loading ? (
                <div className="flex flex-col items-center justify-center gap-3 py-10 text-sm text-[#4A2E20]">
                  <Loader2 className="h-7 w-7 animate-spin text-[#8C521E]" />
                  <span>Searching movie database for verified theatrical poster…</span>
                </div>
              ) : posterPreviewModal.error ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[#B44A2B]/40 bg-[#FBEAE3] p-4 text-sm text-[#7D2812]">
                    {posterPreviewModal.error}
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => handleFetchAndPreviewPoster(posterPreviewModal.movie)}
                      className="rounded-full border border-[#8C521E] px-4 py-2 text-xs font-semibold text-[#3A2014]"
                    >
                      Retry Search
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const target = posterPreviewModal.movie;
                        setPosterPreviewModal(null);
                        setManualPosterModal({ movie: target, url: target.posterUrl || '', saving: false });
                      }}
                      className="rounded-full bg-[#3A2014] px-5 py-2 text-xs font-semibold text-[#FAF4E8]"
                    >
                      Upload Manually
                    </button>
                  </div>
                </div>
              ) : posterPreviewModal.candidate ? (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="mb-1.5 text-xs font-semibold text-[#6B4A35] uppercase">
                        Current Poster
                      </p>
                      <div className="aspect-[3/4] overflow-hidden rounded-xl border border-[#D8C19F] bg-[#24120B]">
                        {posterPreviewModal.movie.posterUrl ? (
                          <img
                            src={posterPreviewModal.movie.posterUrl}
                            alt="Current poster"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-xs text-[#D8C2A2]">
                            No Poster
                          </div>
                        )}
                      </div>
                    </div>
                    <div>
                      <p className="mb-1.5 text-xs font-semibold text-[#8C521E] uppercase">
                        Fetched Match ({posterPreviewModal.candidate.source.toUpperCase()})
                      </p>
                      <div className="aspect-[3/4] overflow-hidden rounded-xl border-2 border-[#C88A3B] bg-[#24120B]">
                        <img
                          src={posterPreviewModal.candidate.posterUrl}
                          alt="Fetched poster preview"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#D8C19F] bg-[#F5EBD9] px-4 py-2.5 text-xs text-[#4A2E20]">
                    <span className="font-semibold">Matched Entry:</span>{' '}
                    {posterPreviewModal.candidate.matchedTitle}
                    {posterPreviewModal.candidate.tmdbId
                      ? ` (TMDB ID: ${posterPreviewModal.candidate.tmdbId})`
                      : ''}
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPosterPreviewModal(null)}
                      className="rounded-full border border-[#8C521E] px-4 py-2 text-xs font-semibold text-[#3A2014]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={posterPreviewModal.applying}
                      onClick={handleApplyPreviewedPoster}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#3A2014] px-5 py-2 text-xs font-bold text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B] disabled:opacity-60"
                    >
                      {posterPreviewModal.applying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>Apply Verified Poster</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Manual Upload / Replace Poster Modal */}
      {manualPosterModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#190C06]/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-[#C88A3B] bg-[#FAF4E8] shadow-2xl">
            <div className="flex items-center justify-between bg-[#26140C] px-6 py-4 text-[#FAF4E8]">
              <h3 className="font-serif-display text-lg font-bold">
                Replace Poster — {manualPosterModal.movie.title}
              </h3>
              <button
                type="button"
                onClick={() => setManualPosterModal(null)}
                className="rounded-full p-1 hover:bg-[#3F2316]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveManualPoster} className="space-y-4 p-6 text-xs sm:text-sm">
              <div>
                <label className="block font-semibold text-[#4A2E20]">
                  Poster HTTPS URL or Upload File
                </label>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    required
                    value={manualPosterModal.url}
                    onChange={(e) =>
                      setManualPosterModal((prev) =>
                        prev ? { ...prev, url: e.target.value } : null
                      )
                    }
                    placeholder="https://image.tmdb.org/t/p/w500/..."
                    className="flex-1 rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3 py-2 text-[#2C1810]"
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#8C521E] bg-[#EFE2CA] px-3 py-2 text-xs font-semibold text-[#3A2014]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleManualPosterFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
              {manualPosterModal.url && (
                <div className="mx-auto aspect-[3/4] w-36 overflow-hidden rounded-xl border border-[#D8C19F] bg-[#24120B]">
                  <img
                    src={manualPosterModal.url}
                    alt="Poster preview"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setManualPosterModal(null)}
                  className="rounded-full border border-[#8C521E] px-4 py-2 text-xs font-semibold text-[#3A2014]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={manualPosterModal.saving}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#3A2014] px-5 py-2 text-xs font-bold text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B] disabled:opacity-60"
                >
                  {manualPosterModal.saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save Poster</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
