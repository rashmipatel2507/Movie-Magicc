import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Film,
  Lock,
  Mail,
  MapPin,
  Minus,
  PlayCircle,
  Plus,
  Printer,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Star,
  Tag,
  Ticket,
  Trash2,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  AuthUser,
  BookingRecord,
  Coupon,
  Movie,
  Showtime,
  SnackCategory,
  SnackItem,
  Theatre,
} from '../types/cinema';
import { MoviePoster } from './MoviePoster';
import { SnackPhoto } from './SnacksSection';

interface BookingFlowProps {
  initialMovie: Movie;
  movies: Movie[];
  theatres: Theatre[];
  showtimes: Showtime[];
  coupons: Coupon[];
  snacks: SnackItem[];
  snackCart: Record<string, number>;
  onAddSnack: (snackId: string, quantity: number) => void;
  onUpdateSnackQty: (snackId: string, quantity: number) => void;
  onRemoveSnack: (snackId: string) => void;
  initialCouponCode?: string;
  currentUser: AuthUser | null;
  authToken: string | null;
  onOpenAuth: () => void;
  onBackHome: () => void;
  onBookingConfirmed: (booking: BookingRecord) => void;
  onOpenProfile: () => void;
}

const ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'] as const;
const COLS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

type PaymentGroup = 'UPI' | 'Cards' | 'Other';

const PAYMENT_OPTIONS: Record<PaymentGroup, string[]> = {
  UPI: ['Google Pay', 'PhonePe', 'Paytm', 'Other UPI Apps'],
  Cards: ['Credit Card', 'Debit Card'],
  Other: ['Net Banking', 'Wallet / Other Methods'],
};

function getSeatTier(row: string): { name: string; extra: number } {
  if (row === 'F' || row === 'G') return { name: 'VIP Recliner', extra: 120 };
  if (row === 'C' || row === 'D' || row === 'E') return { name: 'Executive', extra: 50 };
  return { name: 'Classic', extra: 0 };
}

function getUpcomingDates() {
  const base = new Date();
  base.setHours(12, 0, 0, 0);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    const dayShort = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : days[d.getDay()];
    const dateNum = String(d.getDate()).padStart(2, '0');
    const monthShort = months[d.getMonth()];
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${dateNum}`;
    return {
      iso,
      dayShort,
      dateNum,
      monthShort,
      fullLabel: `${days[d.getDay()]}, ${monthShort} ${d.getDate()}`,
    };
  });
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export const BookingFlow: React.FC<BookingFlowProps> = ({
  initialMovie,
  movies,
  theatres,
  showtimes,
  coupons,
  snacks,
  snackCart,
  onAddSnack,
  onUpdateSnackQty,
  onRemoveSnack,
  initialCouponCode,
  currentUser,
  authToken,
  onOpenAuth,
  onBackHome,
  onBookingConfirmed,
  onOpenProfile,
}) => {
  const [snackTab, setSnackTab] = useState<'All' | SnackCategory>('All');
  const [snackDraftQty, setSnackDraftQty] = useState<Record<string, number>>({});
  const [showSnacksPicker, setShowSnacksPicker] = useState<boolean>(true);
  const bookableMovies = useMemo(
    () => movies.filter((m) => m.status === 'now_showing'),
    [movies]
  );
  const dates = useMemo(() => getUpcomingDates(), []);

  // 1-4: Movie, Theatre, Date, Showtime
  const [selectedMovieId, setSelectedMovieId] = useState<string>(
    initialMovie.status === 'now_showing' ? initialMovie.id : bookableMovies[0]?.id || initialMovie.id
  );
  const [selectedTheatreId, setSelectedTheatreId] = useState<string>(theatres[0]?.id || '');
  const [selectedDateIso, setSelectedDateIso] = useState<string>(dates[0].iso);
  const [selectedShowtimeId, setSelectedShowtimeId] = useState<string>(showtimes[2]?.id || showtimes[0]?.id || '');

  // 5: Seats from backend
  const [occupiedSeats, setOccupiedSeats] = useState<Set<string>>(new Set());
  const [loadingSeats, setLoadingSeats] = useState<boolean>(false);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);

  // 6 & 7: Ticket Summary & Backend-Validated Coupon
  const [couponInput, setCouponInput] = useState<string>(initialCouponCode || '');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    title: string;
    discountAmount: number;
  } | null>(null);
  const [couponError, setCouponError] = useState<string>('');
  const [validatingCoupon, setValidatingCoupon] = useState<boolean>(false);

  // 8: Payment Options & Guest Details
  const [paymentGroup, setPaymentGroup] = useState<PaymentGroup>('UPI');
  const [paymentProvider, setPaymentProvider] = useState<string>('Google Pay');
  const [guestName, setGuestName] = useState<string>(currentUser?.name || '');
  const [guestEmail, setGuestEmail] = useState<string>(currentUser?.email || '');
  const [guestPhone, setGuestPhone] = useState<string>(currentUser?.phone || '');
  const [formError, setFormError] = useState<string>('');
  const [processingPayment, setProcessingPayment] = useState<boolean>(false);

  // Sandbox Checkout Modal State
  const [sandboxModal, setSandboxModal] = useState<{
    bookingId: string;
    bookingRef: string;
    orderId: string;
    amountPaise: number;
    sandboxToken: string;
    finalAmount: number;
  } | null>(null);

  // 9: Confirmation
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);
  const [emailStatusMsg, setEmailStatusMsg] = useState<string>('');
  const [showEmailPreview, setShowEmailPreview] = useState<boolean>(false);

  useEffect(() => {
    if (!selectedTheatreId && theatres[0]?.id) {
      setSelectedTheatreId(theatres[0].id);
    }
  }, [theatres, selectedTheatreId]);

  useEffect(() => {
    if (!selectedShowtimeId && (showtimes[2]?.id || showtimes[0]?.id)) {
      setSelectedShowtimeId(showtimes[2]?.id || showtimes[0]?.id || '');
    }
  }, [showtimes, selectedShowtimeId]);

  useEffect(() => {
    if (currentUser) {
      if (!guestName) setGuestName(currentUser.name);
      if (!guestEmail) setGuestEmail(currentUser.email);
      if (!guestPhone && currentUser.phone) setGuestPhone(currentUser.phone);
    }
  }, [currentUser]);

  const selectedMovie = useMemo(
    () => bookableMovies.find((m) => m.id === selectedMovieId) || bookableMovies[0] || initialMovie,
    [bookableMovies, selectedMovieId, initialMovie]
  );
  const selectedTheatre = useMemo(
    () => theatres.find((t) => t.id === selectedTheatreId) || theatres[0],
    [theatres, selectedTheatreId]
  );
  const selectedDateObj = useMemo(
    () => dates.find((d) => d.iso === selectedDateIso) || dates[0],
    [dates, selectedDateIso]
  );
  const selectedShowtime = useMemo(
    () => showtimes.find((s) => s.id === selectedShowtimeId) || showtimes[0],
    [showtimes, selectedShowtimeId]
  );

  // Fetch occupied seats from server whenever screening changes
  const fetchOccupiedSeats = async () => {
    if (!selectedMovie || !selectedTheatre || !selectedShowtime) return;
    setLoadingSeats(true);
    try {
      const qs = new URLSearchParams({
        movieId: selectedMovie.id,
        theatreId: selectedTheatre.id,
        dateIso: selectedDateObj.iso,
        showtimeId: selectedShowtime.id,
      });
      const res = await apiFetch<{ occupiedSeats: string[] }>(`/api/seats/occupied?${qs.toString()}`);
      const occ = new Set(res.occupiedSeats);
      setOccupiedSeats(occ);
      setSelectedSeats((prev) => prev.filter((s) => !occ.has(s)));
    } catch {
      setOccupiedSeats(new Set());
    } finally {
      setLoadingSeats(false);
    }
  };

  useEffect(() => {
    fetchOccupiedSeats();
  }, [selectedMovie?.id, selectedTheatre?.id, selectedDateObj.iso, selectedShowtime?.id]);

  // Clear applied coupon if seat count drops to 0
  useEffect(() => {
    if (selectedSeats.length === 0 && appliedCoupon) {
      setAppliedCoupon(null);
    }
  }, [selectedSeats.length]);

  const selectedSnackEntries = useMemo(() => {
    return Object.entries(snackCart)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const snack = snacks.find((s) => s.id === id);
        if (!snack) return null;
        return {
          snack,
          quantity: qty,
          subtotal: Number((snack.price * qty).toFixed(2)),
        };
      })
      .filter((e): e is { snack: SnackItem; quantity: number; subtotal: number } => e !== null);
  }, [snackCart, snacks]);

  const filteredBookingSnacks = useMemo(() => {
    if (snackTab === 'All') return snacks;
    return snacks.filter((s) => s.category === snackTab);
  }, [snacks, snackTab]);

  const pricing = useMemo(() => {
    const snacksAmount = Number(
      selectedSnackEntries.reduce((sum, item) => sum + item.subtotal, 0).toFixed(2)
    );
    if (!selectedMovie || !selectedTheatre || !selectedShowtime) {
      return {
        basePerSeat: 240,
        originalAmount: 0,
        convenienceFee: 0,
        snacksAmount,
        discountAmount: 0,
        finalAmount: 0,
        seatTierSummary: '',
      };
    }
    const basePerSeat = Math.max(
      120,
      Math.round((selectedMovie.basePrice + selectedShowtime.priceDelta) * selectedTheatre.priceMultiplier)
    );
    let originalAmount = 0;
    const tierCounts: Record<string, number> = {};
    selectedSeats.forEach((seat) => {
      const tier = getSeatTier(seat[0]);
      originalAmount += basePerSeat + tier.extra;
      tierCounts[tier.name] = (tierCounts[tier.name] ?? 0) + 1;
    });
    const convenienceFee = selectedSeats.length > 0 ? Number((selectedSeats.length * 25).toFixed(2)) : 0;
    const discountAmount = appliedCoupon ? appliedCoupon.discountAmount : 0;
    const finalAmount =
      selectedSeats.length > 0
        ? Math.max(1, Number((originalAmount + convenienceFee + snacksAmount - discountAmount).toFixed(2)))
        : 0;
    const seatTierSummary = Object.entries(tierCounts)
      .map(([name, count]) => `${count}× ${name}`)
      .join(', ');

    return {
      basePerSeat,
      originalAmount,
      convenienceFee,
      snacksAmount,
      discountAmount,
      finalAmount,
      seatTierSummary,
    };
  }, [selectedMovie, selectedTheatre, selectedShowtime, selectedSeats, selectedSnackEntries, appliedCoupon]);

  // Re-validate coupon if subtotal changes while applied
  useEffect(() => {
    if (!appliedCoupon || !authToken || pricing.originalAmount <= 0) return;
    apiFetch<{ valid: boolean; coupon: { code: string; title: string }; discountAmount: number }>(
      '/api/coupons/validate',
      {
        method: 'POST',
        token: authToken,
        body: JSON.stringify({ code: appliedCoupon.code, ticketSubtotal: pricing.originalAmount }),
      }
    )
      .then((res) => {
        setAppliedCoupon({
          code: res.coupon.code,
          title: res.coupon.title,
          discountAmount: res.discountAmount,
        });
        setCouponError('');
      })
      .catch((err) => {
        setAppliedCoupon(null);
        setCouponError(err instanceof Error ? err.message : 'Coupon no longer applicable.');
      });
  }, [pricing.originalAmount]);

  const toggleSeat = (seatId: string) => {
    if (occupiedSeats.has(seatId)) return;
    setFormError('');
    setSelectedSeats((prev) => {
      if (prev.includes(seatId)) {
        return prev.filter((s) => s !== seatId);
      }
      if (prev.length >= 8) {
        setFormError('Maximum 8 seats can be selected per booking.');
        return prev;
      }
      return [...prev, seatId].sort((a, b) => {
        if (a[0] !== b[0]) return a[0].localeCompare(b[0]);
        return Number(a.slice(1)) - Number(b.slice(1));
      });
    });
  };

  const handleApplyCoupon = async (overrideCode?: string) => {
    const code = (overrideCode ?? couponInput).trim().toUpperCase();
    setCouponError('');
    if (!code) {
      setAppliedCoupon(null);
      return;
    }
    if (!authToken || !currentUser) {
      setCouponError('Please sign in first to validate and apply coupons.');
      onOpenAuth();
      return;
    }
    if (selectedSeats.length === 0) {
      setCouponError('Select at least 1 seat before applying a coupon.');
      return;
    }
    setValidatingCoupon(true);
    try {
      const res = await apiFetch<{
        valid: boolean;
        coupon: { code: string; title: string };
        discountAmount: number;
      }>('/api/coupons/validate', {
        method: 'POST',
        token: authToken,
        body: JSON.stringify({ code, ticketSubtotal: pricing.originalAmount }),
      });
      setCouponInput(res.coupon.code);
      setAppliedCoupon({
        code: res.coupon.code,
        title: res.coupon.title,
        discountAmount: res.discountAmount,
      });
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon code.');
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleInitiateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!authToken || !currentUser) {
      setFormError('Please sign in with a customer account to complete your booking.');
      onOpenAuth();
      return;
    }
    if (currentUser.role !== 'customer') {
      setFormError('Please sign in with a customer account (not admin) to book tickets.');
      return;
    }
    if (selectedSeats.length === 0) {
      setFormError('Please select at least 1 seat from the auditorium map.');
      return;
    }
    if (!guestName.trim() || !guestEmail.trim() || !guestPhone.trim()) {
      setFormError('Please enter your full name, email address, and phone number.');
      return;
    }

    setProcessingPayment(true);
    try {
      const res = await apiFetch<{
        bookingId: string;
        bookingRef: string;
        order: {
          orderId: string;
          amountPaise: number;
          currency: 'INR';
          mode: 'razorpay_test' | 'sandbox';
          keyId?: string;
          sandboxToken?: string;
        };
        pricing: { finalAmount: number };
      }>('/api/bookings/initiate', {
        method: 'POST',
        token: authToken,
        body: JSON.stringify({
          movieId: selectedMovie.id,
          theatreId: selectedTheatre.id,
          dateIso: selectedDateObj.iso,
          dateLabel: selectedDateObj.fullLabel,
          showtimeId: selectedShowtime.id,
          seats: selectedSeats,
          snacks: selectedSnackEntries.map((entry) => ({
            id: entry.snack.id,
            quantity: entry.quantity,
          })),
          couponCode: appliedCoupon?.code || '',
          paymentMethod: paymentGroup,
          paymentProvider,
          guestName: guestName.trim(),
          guestEmail: guestEmail.trim(),
          guestPhone: guestPhone.trim(),
        }),
      });

      if (res.order.mode === 'razorpay_test' && res.order.keyId && window.Razorpay) {
        const rzp = new window.Razorpay({
          key: res.order.keyId,
          amount: res.order.amountPaise,
          currency: res.order.currency,
          name: 'MovieBook Cinema',
          description: `${selectedMovie.title} (${selectedSeats.join(', ')})`,
          order_id: res.order.orderId,
          prefill: {
            name: guestName.trim(),
            email: guestEmail.trim(),
            contact: guestPhone.trim(),
          },
          theme: { color: '#3A2014' },
          handler: async (rzpRes: {
            razorpay_payment_id: string;
            razorpay_order_id: string;
            razorpay_signature: string;
          }) => {
            await completeVerification({
              bookingId: res.bookingId,
              mode: 'razorpay_test',
              orderId: rzpRes.razorpay_order_id,
              paymentId: rzpRes.razorpay_payment_id,
              signature: rzpRes.razorpay_signature,
            });
          },
          modal: {
            ondismiss: () => {
              apiFetch(`/api/bookings/${res.bookingId}/cancel-pending`, {
                method: 'POST',
                token: authToken,
              }).finally(() => {
                setProcessingPayment(false);
                fetchOccupiedSeats();
              });
            },
          },
        });
        rzp.open();
      } else {
        setSandboxModal({
          bookingId: res.bookingId,
          bookingRef: res.bookingRef,
          orderId: res.order.orderId,
          amountPaise: res.order.amountPaise,
          sandboxToken: res.order.sandboxToken || '',
          finalAmount: res.pricing.finalAmount,
        });
        setProcessingPayment(false);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to initiate booking.');
      setProcessingPayment(false);
      fetchOccupiedSeats();
    }
  };

  const completeVerification = async (payload: {
    bookingId: string;
    mode: 'razorpay_test' | 'sandbox';
    orderId: string;
    paymentId: string;
    signature: string;
    sandboxToken?: string;
  }) => {
    setProcessingPayment(true);
    try {
      const verifyRes = await apiFetch<{
        verified: boolean;
        emailSent: boolean;
        emailMode: 'smtp' | 'preview';
        booking: BookingRecord;
      }>('/api/bookings/verify-payment', {
        method: 'POST',
        token: authToken,
        body: JSON.stringify({
          ...payload,
          paymentMethod: paymentGroup,
          paymentProvider,
        }),
      });
      setSandboxModal(null);
      setConfirmedBooking(verifyRes.booking);
      setEmailStatusMsg(
        verifyRes.emailSent
          ? verifyRes.emailMode === 'smtp'
            ? `Confirmation email sent to ${verifyRes.booking.guest_email}`
            : `Confirmation email generated & queued for ${verifyRes.booking.guest_email} (SMTP preview available below)`
          : 'Booking confirmed! Email delivery pending.'
      );
      onBookingConfirmed(verifyRes.booking);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Payment verification failed.');
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleSandboxAuthorize = () => {
    if (!sandboxModal) return;
    const randomPayId = `pay_sbx_${Math.random().toString(36).substring(2, 10)}`;
    completeVerification({
      bookingId: sandboxModal.bookingId,
      mode: 'sandbox',
      orderId: sandboxModal.orderId,
      paymentId: randomPayId,
      signature: sandboxModal.sandboxToken,
      sandboxToken: sandboxModal.sandboxToken,
    });
  };

  const handleSandboxCancel = async () => {
    if (!sandboxModal || !authToken) {
      setSandboxModal(null);
      return;
    }
    await apiFetch(`/api/bookings/${sandboxModal.bookingId}/cancel-pending`, {
      method: 'POST',
      token: authToken,
    }).catch(() => {});
    setSandboxModal(null);
    fetchOccupiedSeats();
  };

  // STEP 9: Booking Confirmation Screen
  if (confirmedBooking) {
    return (
      <section className="mx-auto max-w-[960px] px-5 py-10 sm:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#6E4427] hover:text-[#2C1810]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </button>
          <span className="text-xs font-semibold tracking-wider text-[#8C521E] uppercase">
            Step 9 of 9 &middot; Booking Confirmed
          </span>
        </div>

        <div className="overflow-hidden rounded-3xl border-2 border-[#C88A3B] bg-[#FAF4E8] shadow-[0_18px_40px_rgba(44,24,16,0.16)]">
          <div className="bg-gradient-to-r from-[#2A160E] via-[#3B2014] to-[#2A160E] px-6 py-6 text-[#FAF4E8] sm:px-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#C88A3B] text-[#24120B]">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-xs font-semibold tracking-widest text-[#DFB16B] uppercase">
                    Payment Verified &amp; Confirmed
                  </p>
                  <h1 className="font-serif-display text-2xl font-bold sm:text-3xl">
                    Enjoy the Show, {confirmedBooking.guest_name}!
                  </h1>
                </div>
              </div>
              <div className="rounded-xl border border-[#DFB16B]/40 bg-[#21100A] px-4 py-2 text-right">
                <p className="text-[11px] text-[#D9B98A] uppercase">Booking ID</p>
                <p className="font-mono-ticket text-base font-bold text-[#DFB16B]">
                  {confirmedBooking.booking_ref}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 p-6 sm:p-8 md:grid-cols-12">
            <div className="md:col-span-4">
              <div className="mx-auto aspect-[3/4] max-w-[200px] overflow-hidden rounded-2xl border border-[#D8C19F] shadow-md">
                <MoviePoster movie={selectedMovie} className="h-full w-full" />
              </div>
            </div>

            <div className="flex flex-col justify-between md:col-span-8">
              <div>
                <h2 className="font-serif-display text-2xl font-bold text-[#2C1810]">
                  {confirmedBooking.movie_title}
                </h2>
                <p className="mt-1 text-xs font-medium text-[#6B4A35]">
                  {confirmedBooking.movie_language} &middot; {confirmedBooking.format} &middot; {confirmedBooking.seat_count} Ticket(s)
                </p>

                <div className="mt-4 grid grid-cols-1 gap-3.5 rounded-2xl border border-[#E5D3B6] bg-[#F5EBD9]/75 p-4 sm:grid-cols-2">
                  <div>
                    <p className="text-[11px] font-semibold text-[#8C521E] uppercase">Theatre</p>
                    <p className="mt-0.5 text-sm font-bold text-[#2C1810]">{confirmedBooking.theatre_name}</p>
                    <p className="text-xs text-[#6B4A35]">{confirmedBooking.theatre_location}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-[#8C521E] uppercase">Date &amp; Showtime</p>
                    <p className="mt-0.5 text-sm font-bold text-[#2C1810]">{confirmedBooking.date_label}</p>
                    <p className="text-xs text-[#6B4A35]">{confirmedBooking.showtime_time}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-[#8C521E] uppercase">Selected Seats</p>
                    <p className="font-mono-ticket mt-0.5 text-sm font-bold text-[#2C1810]">
                      {confirmedBooking.seats.join(', ')}
                    </p>
                    <p className="text-xs text-[#6B4A35]">{confirmedBooking.seat_tier_summary}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-[#8C521E] uppercase">Payment Summary</p>
                    <p className="font-mono-ticket mt-0.5 text-sm font-bold text-[#2C1810]">
                      Paid ₹{Number(confirmedBooking.final_amount).toFixed(2)}
                    </p>
                    <p className="text-xs text-[#6B4A35]">
                      {confirmedBooking.payment_method} ({confirmedBooking.payment_provider})
                      {confirmedBooking.discount_amount > 0
                        ? ` · Saved ₹${Number(confirmedBooking.discount_amount).toFixed(2)}`
                        : ''}
                    </p>
                  </div>
                </div>

                {confirmedBooking.snack_items && confirmedBooking.snack_items.length > 0 && (
                  <div className="mt-4 rounded-2xl border border-[#E5D3B6] bg-[#F5EBD9]/75 p-4">
                    <div className="mb-2 flex items-center justify-between text-xs font-bold text-[#8C521E] uppercase">
                      <span>Snacks &amp; Beverages Pre-Order</span>
                      <span className="font-mono-ticket">
                        ₹{Number(confirmedBooking.snacks_amount || 0).toFixed(2)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 text-xs text-[#2C1810] sm:grid-cols-2">
                      {confirmedBooking.snack_items.map((item) => (
                        <div key={item.id} className="flex justify-between rounded-lg bg-[#FAF4E8] px-3 py-1.5">
                          <span>
                            {item.name} &times; {item.quantity}
                          </span>
                          <span className="font-mono-ticket font-bold">
                            ₹{Number(item.subtotal).toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {emailStatusMsg && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C88A3B]/50 bg-[#EFE2CA] px-4 py-2.5 text-xs text-[#3A2014]">
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-[#8C521E]" />
                      <span>{emailStatusMsg}</span>
                    </div>
                    {confirmedBooking.email_html && (
                      <button
                        type="button"
                        onClick={() => setShowEmailPreview((p) => !p)}
                        className="font-bold text-[#7A4419] underline hover:text-[#2C1810]"
                      >
                        {showEmailPreview ? 'Hide Email Receipt' : 'View Confirmation Email'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-[#CBB18D] pt-5">
                <p className="font-mono-ticket text-xs text-[#6B4A35]">
                  Ref: {confirmedBooking.payment_reference}
                </p>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#8C521E] px-4 py-2 text-xs font-semibold text-[#3A2014] hover:bg-[#EFE2CA]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print Ticket</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#3A2014] bg-[#EFE2CA] px-4 py-2 text-xs font-semibold text-[#2C1810] hover:bg-[#E2CEA9]"
                  >
                    <Ticket className="h-3.5 w-3.5" />
                    <span>Booking History</span>
                  </button>
                  <button
                    type="button"
                    onClick={onBackHome}
                    className="rounded-full bg-[#3A2014] px-5 py-2 text-xs font-semibold text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]"
                  >
                    Book Another Movie
                  </button>
                </div>
              </div>
            </div>
          </div>

          {showEmailPreview && confirmedBooking.email_html && (
            <div className="border-t border-[#D8C19F] bg-[#EFE2CA] p-6">
              <p className="mb-3 text-xs font-bold text-[#4A2E20] uppercase">
                Confirmation Email Sent to {confirmedBooking.guest_email}
              </p>
              <iframe
                title="Confirmation Email Preview"
                srcDoc={confirmedBooking.email_html}
                sandbox=""
                className="h-[520px] w-full rounded-2xl border border-[#C88A3B] bg-white"
              />
            </div>
          )}
        </div>
      </section>
    );
  }

  const stepLabels = [
    '1. Movie',
    '2. Theatre',
    '3. Date',
    '4. Showtime',
    '5. Seats',
    '6. Summary',
    '7. Coupon',
    '8. Payment',
    '9. Confirmed',
  ];

  const activeStep = selectedSeats.length > 0 ? (appliedCoupon ? 8 : 6) : 5;

  return (
    <section className="mx-auto max-w-[1280px] px-4 py-8 sm:px-8">
      {/* Header & 9-Step Indicator */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#6E4427] transition-colors hover:text-[#2C1810]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Movies</span>
        </button>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {stepLabels.map((label, idx) => {
            const num = idx + 1;
            const isCurrent = num === activeStep;
            const isDone = num < activeStep;
            return (
              <span
                key={label}
                className={`rounded-full px-2.5 py-1 font-semibold whitespace-nowrap ${
                  isCurrent
                    ? 'bg-[#3A2014] text-[#DFB16B]'
                    : isDone
                      ? 'bg-[#C88A3B]/25 text-[#4A2E20]'
                      : 'bg-[#E9D9BF] text-[#7D5E46]'
                }`}
              >
                {label}
              </span>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* LEFT COLUMN: Steps 1 to 5 + Step 8 Payment Options */}
        <div className="space-y-6 lg:col-span-8">
          {/* STEP 1: Movie Selection */}
          <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-5 shadow-sm sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-serif-display flex items-center gap-2 text-xl font-bold text-[#2C1810]">
                <Film className="h-5 w-5 text-[#9C6226]" />
                <span>1. Movie Selection</span>
              </h2>
              {selectedMovie.trailerUrl && (
                <a
                  href={selectedMovie.trailerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8C521E] hover:text-[#2C1810]"
                >
                  <PlayCircle className="h-4 w-4" />
                  <span>Watch Trailer</span>
                </a>
              )}
            </div>

            <div className="flex flex-col gap-5 sm:flex-row">
              <div className="aspect-[3/4] w-32 shrink-0 overflow-hidden rounded-xl border border-[#D8C19F] shadow-sm">
                <MoviePoster movie={selectedMovie} className="h-full w-full" />
              </div>

              <div className="flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-serif-display text-2xl font-bold text-[#2C1810]">
                      {selectedMovie.title}
                    </h3>
                    <p className="mt-1 text-xs font-medium text-[#6B4A35]">
                      {selectedMovie.language} &middot; {selectedMovie.genres.join(', ')} &middot; {selectedMovie.duration} &middot; {selectedMovie.certificate}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 rounded-lg bg-[#3A2014] px-2.5 py-1 text-xs font-semibold text-[#FAF4E8] tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-[#DFB16B] text-[#DFB16B]" />
                    <span>{selectedMovie.rating.toFixed(1)}</span>
                  </div>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-[#4A2E20]">
                  {selectedMovie.synopsis}
                </p>

                <div className="mt-4">
                  <label htmlFor="booking-movie-select" className="block text-xs font-semibold text-[#6B4A35]">
                    Switch Movie
                  </label>
                  <select
                    id="booking-movie-select"
                    value={selectedMovie.id}
                    onChange={(e) => {
                      setSelectedMovieId(e.target.value);
                      setSelectedSeats([]);
                      setAppliedCoupon(null);
                    }}
                    className="mt-1 w-full max-w-sm rounded-xl border border-[#CBB18D] bg-[#F5EBD9] px-3.5 py-2 text-sm font-semibold text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
                  >
                    {bookableMovies.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title} ({m.language} · ₹{m.basePrice})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* STEP 2: Theatre Selection */}
          <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-5 shadow-sm sm:p-6">
            <h2 className="font-serif-display mb-4 flex items-center gap-2 text-xl font-bold text-[#2C1810]">
              <MapPin className="h-5 w-5 text-[#9C6226]" />
              <span>2. Theatre Selection</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {theatres.map((theatre) => {
                const isSelected = theatre.id === selectedTheatre?.id;
                return (
                  <button
                    key={theatre.id}
                    type="button"
                    onClick={() => {
                      setSelectedTheatreId(theatre.id);
                      setSelectedSeats([]);
                    }}
                    className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                      isSelected
                        ? 'border-[#3A2014] bg-[#3A2014] text-[#FAF4E8] shadow-md'
                        : 'border-[#DEC9A8] bg-[#F5EBD9]/75 text-[#2C1810] hover:border-[#C88A3B] hover:bg-[#EFE2CA]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-serif-display text-base font-bold">{theatre.name}</p>
                        <p className={`mt-0.5 text-xs ${isSelected ? 'text-[#DFC7A0]' : 'text-[#6B4A35]'}`}>
                          {theatre.location} &middot; {theatre.distance}
                        </p>
                      </div>
                      {isSelected && <Check className="h-4 w-4 shrink-0 text-[#DFB16B]" />}
                    </div>
                    <div className={`mt-3 text-xs font-medium ${isSelected ? 'text-[#DFB16B]' : 'text-[#8C521E]'}`}>
                      {theatre.format}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 3 & STEP 4: Date & Showtime */}
          <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-5 shadow-sm sm:p-6">
            <div className="space-y-6">
              <div>
                <h2 className="font-serif-display mb-3 flex items-center gap-2 text-xl font-bold text-[#2C1810]">
                  <Calendar className="h-5 w-5 text-[#9C6226]" />
                  <span>3. Date Selection</span>
                </h2>
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-7">
                  {dates.map((d) => {
                    const isSelected = d.iso === selectedDateIso;
                    return (
                      <button
                        key={d.iso}
                        type="button"
                        onClick={() => {
                          setSelectedDateIso(d.iso);
                          setSelectedSeats([]);
                        }}
                        className={`flex flex-col items-center rounded-xl border px-2 py-2.5 transition-all ${
                          isSelected
                            ? 'border-[#3A2014] bg-[#3A2014] text-[#FAF4E8] shadow-sm'
                            : 'border-[#DEC9A8] bg-[#F5EBD9]/75 text-[#2C1810] hover:border-[#C88A3B]'
                        }`}
                      >
                        <span className={`text-[11px] font-medium ${isSelected ? 'text-[#DFB16B]' : 'text-[#6B4A35]'}`}>
                          {d.dayShort}
                        </span>
                        <span className="font-mono-ticket text-lg font-bold leading-tight">{d.dateNum}</span>
                        <span className={`text-[11px] ${isSelected ? 'text-[#E8D5B7]' : 'text-[#7D5E46]'}`}>
                          {d.monthShort}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[#E6D4B8] pt-5">
                <h2 className="font-serif-display mb-3 flex items-center gap-2 text-xl font-bold text-[#2C1810]">
                  <Clock className="h-5 w-5 text-[#9C6226]" />
                  <span>4. Showtime Selection</span>
                </h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {showtimes.map((st) => {
                    const isSelected = st.id === selectedShowtime?.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setSelectedShowtimeId(st.id);
                          setSelectedSeats([]);
                        }}
                        className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                          isSelected
                            ? 'border-[#3A2014] bg-[#3A2014] text-[#FAF4E8] shadow-sm'
                            : 'border-[#DEC9A8] bg-[#F5EBD9]/75 text-[#2C1810] hover:border-[#C88A3B]'
                        }`}
                      >
                        <span className="font-mono-ticket text-sm font-bold">{st.time}</span>
                        <span className={`mt-0.5 text-[11px] ${isSelected ? 'text-[#DFB16B]' : 'text-[#8C521E]'}`}>
                          {st.format}
                        </span>
                        <span className={`mt-1 text-[10px] ${isSelected ? 'text-[#E5D3B6]' : 'text-[#6B4A35]'}`}>
                          {st.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* STEP 5: Interactive Seat Selection */}
          <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-5 shadow-sm sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif-display flex items-center gap-2 text-xl font-bold text-[#2C1810]">
                <Users className="h-5 w-5 text-[#9C6226]" />
                <span>5. Seat Selection</span>
              </h2>
              <span className="text-xs font-medium text-[#6B4A35]">
                {loadingSeats ? 'Syncing seat availability...' : 'Live auditorium availability (max 8 seats)'}
              </span>
            </div>

            <div className="mb-6 flex flex-wrap items-center justify-center gap-5 rounded-xl border border-[#E5D3B6] bg-[#F5EBD9]/75 px-4 py-2.5 text-xs font-medium text-[#4A2E20]">
              <div className="flex items-center gap-2">
                <span className="inline-block h-4 w-4 rounded border border-[#9C6226] bg-[#FAF4E8]" />
                <span>Available</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-[#C88A3B] text-[9px] font-bold text-[#24120B]">
                  ✓
                </span>
                <span>Selected</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-[#5A3A28] text-[9px] font-bold text-[#D9C3A3]">
                  ×
                </span>
                <span>Occupied / Booked</span>
              </div>
            </div>

            <div className="mx-auto mb-7 max-w-md text-center">
              <div className="h-3 w-full rounded-t-[100%] border-t-4 border-[#C88A3B] bg-gradient-to-b from-[#DFB16B]/35 to-transparent" />
              <p className="mt-1 text-[11px] font-semibold tracking-widest text-[#8C521E] uppercase">
                Screen &middot; {selectedShowtime?.format}
              </p>
            </div>

            <div className="overflow-x-auto pb-2">
              <div className="mx-auto min-w-[460px] max-w-xl space-y-2.5">
                {ROWS.map((row) => {
                  const tier = getSeatTier(row);
                  const seatPrice = pricing.basePerSeat + tier.extra;
                  return (
                    <div key={row}>
                      {(row === 'A' || row === 'C' || row === 'F') && (
                        <div className="mb-1.5 mt-2 flex items-center justify-between border-b border-[#E7D6BC] pb-1 text-[11px] font-semibold text-[#7A4B2A]">
                          <span>{tier.name} Tier</span>
                          <span className="font-mono-ticket">₹{seatPrice} / seat</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-ticket w-5 text-xs font-bold text-[#6B4A35]">{row}</span>
                        <div className="flex flex-1 items-center justify-center gap-1.5">
                          {COLS.map((col) => {
                            const seatId = `${row}${col}`;
                            const isOccupied = occupiedSeats.has(seatId);
                            const isSelected = selectedSeats.includes(seatId);
                            return (
                              <React.Fragment key={seatId}>
                                <button
                                  type="button"
                                  disabled={isOccupied}
                                  onClick={() => toggleSeat(seatId)}
                                  aria-label={`Seat ${seatId}, ${tier.name}, ₹${seatPrice}, ${
                                    isOccupied ? 'occupied' : isSelected ? 'selected' : 'available'
                                  }`}
                                  className={`font-mono-ticket flex h-8 w-8 items-center justify-center rounded-t-lg rounded-b-sm border text-[11px] font-semibold transition-all ${
                                    isOccupied
                                      ? 'cursor-not-allowed border-[#4A2E20] bg-[#5A3A28] text-[#CBB18D]/70'
                                      : isSelected
                                        ? 'scale-105 border-[#3A2014] bg-[#C88A3B] text-[#24120B] shadow-sm'
                                        : 'border-[#B68B56] bg-[#FAF4E8] text-[#2C1810] hover:border-[#3A2014] hover:bg-[#EFE2CA]'
                                  }`}
                                >
                                  {isOccupied ? '×' : col}
                                </button>
                                {col === 5 && <div className="w-5 shrink-0" aria-hidden="true" />}
                              </React.Fragment>
                            );
                          })}
                        </div>
                        <span className="font-mono-ticket w-5 text-right text-xs font-bold text-[#6B4A35]">{row}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* OPTIONAL SNACKS & BEVERAGES ADD-ON */}
          <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif-display flex items-center gap-2 text-xl font-bold text-[#2C1810]">
                  <UtensilsCrossed className="h-5 w-5 text-[#9C6226]" />
                  <span>Add Snacks &amp; Beverages (Optional)</span>
                </h2>
                <p className="mt-1 text-xs text-[#6B4A35]">
                  Grab freshly popped popcorn, chilled drinks, quick bites, or value combos—or skip straight to payment.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSnacksPicker((prev) => !prev)}
                className="rounded-full border border-[#8C521E] bg-[#EFE2CA] px-4 py-1.5 text-xs font-semibold text-[#3A2014] hover:bg-[#E4D1B0]"
              >
                {showSnacksPicker ? 'Hide Snacks Menu' : 'Browse Snacks Menu'}
              </button>
            </div>

            {showSnacksPicker && (
              <div className="mt-4">
                <div className="mb-4 flex flex-wrap gap-1.5 rounded-xl border border-[#DFC9A8] bg-[#EFE2CA] p-1">
                  {(['All', 'Popcorn', 'Beverages', 'Quick Bites', 'Combos'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSnackTab(cat)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        snackTab === cat
                          ? 'bg-[#3A2014] text-[#DFB16B]'
                          : 'text-[#4A2E20] hover:bg-[#E4D1B0]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="grid max-h-[420px] grid-cols-1 gap-3.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredBookingSnacks.map((snack) => {
                    const inCart = snackCart[snack.id] ?? 0;
                    const draft = snackDraftQty[snack.id] ?? 1;
                    return (
                      <div
                        key={snack.id}
                        className="flex flex-col overflow-hidden rounded-xl border border-[#DEC9A8] bg-[#F5EBD9]/75"
                      >
                        <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#2E1810]">
                          <SnackPhoto
                            imageUrl={snack.imageUrl}
                            name={snack.name}
                            category={snack.category}
                          />
                          {inCart > 0 && (
                            <span className="font-mono-ticket absolute top-2 right-2 rounded-full bg-[#C88A3B] px-2 py-0.5 text-[10px] font-bold text-[#24120B]">
                              {inCart} added
                            </span>
                          )}
                        </div>
                        <div className="flex flex-1 flex-col justify-between p-3">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-serif-display text-sm font-bold leading-snug text-[#2C1810]">
                                {snack.name}
                              </p>
                              <span className="font-mono-ticket shrink-0 text-xs font-bold text-[#7A4419]">
                                ₹{snack.price}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-[11px] text-[#5B3C2B]">
                              {snack.description}
                            </p>
                          </div>

                          <div className="mt-3 flex items-center gap-1.5 border-t border-[#DEC9A8] pt-2.5">
                            <div className="flex items-center rounded-lg border border-[#CBB18D] bg-[#FAF4E8]">
                              <button
                                type="button"
                                onClick={() =>
                                  setSnackDraftQty((p) => ({
                                    ...p,
                                    [snack.id]: Math.max(1, (p[snack.id] ?? 1) - 1),
                                  }))
                                }
                                aria-label={`Decrease quantity for ${snack.name}`}
                                className="flex h-7 w-6 items-center justify-center text-[#3A2014] hover:bg-[#EFE2CA] rounded-l-lg"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="font-mono-ticket w-5 text-center text-xs font-bold text-[#2C1810]">
                                {draft}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setSnackDraftQty((p) => ({
                                    ...p,
                                    [snack.id]: Math.min(10, (p[snack.id] ?? 1) + 1),
                                  }))
                                }
                                aria-label={`Increase quantity for ${snack.name}`}
                                className="flex h-7 w-6 items-center justify-center text-[#3A2014] hover:bg-[#EFE2CA] rounded-r-lg"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => onAddSnack(snack.id, draft)}
                              className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#3A2014] py-1.5 px-2 text-[11px] font-bold text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]"
                            >
                              <ShoppingBag className="h-3 w-3" />
                              <span>Add to Cart</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* STEP 8: Payment Options Section */}
          <div className="rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-5 shadow-sm sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif-display flex items-center gap-2 text-xl font-bold text-[#2C1810]">
                <Wallet className="h-5 w-5 text-[#9C6226]" />
                <span>8. Payment Options (Razorpay Sandbox)</span>
              </h2>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#6B4A35]">
                <Lock className="h-3.5 w-3.5 text-[#8C521E]" />
                <span>No raw card or UPI credentials stored</span>
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#DFC9A8] bg-[#EFE2CA] p-1.5 text-xs font-semibold">
              {(['UPI', 'Cards', 'Other'] as PaymentGroup[]).map((group) => {
                const active = paymentGroup === group;
                return (
                  <button
                    key={group}
                    type="button"
                    onClick={() => {
                      setPaymentGroup(group);
                      setPaymentProvider(PAYMENT_OPTIONS[group][0]);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 transition-colors ${
                      active ? 'bg-[#3A2014] text-[#FAF4E8] shadow-xs' : 'text-[#4A2E20] hover:bg-[#E4D1B0]'
                    }`}
                  >
                    {group === 'UPI' && <Smartphone className="h-3.5 w-3.5" />}
                    {group === 'Cards' && <CreditCard className="h-3.5 w-3.5" />}
                    {group === 'Other' && <Building2 className="h-3.5 w-3.5" />}
                    <span>{group === 'Other' ? 'Other Payment Options' : group}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {PAYMENT_OPTIONS[paymentGroup].map((provider) => {
                const selected = paymentProvider === provider;
                return (
                  <button
                    key={provider}
                    type="button"
                    onClick={() => setPaymentProvider(provider)}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-3 text-left text-xs font-semibold transition-all ${
                      selected
                        ? 'border-[#3A2014] bg-[#3A2014] text-[#DFB16B] shadow-sm'
                        : 'border-[#DEC9A8] bg-[#F5EBD9]/75 text-[#2C1810] hover:border-[#C88A3B]'
                    }`}
                  >
                    <span>{provider}</span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: STEPS 6, 7 & 8 Summary + Checkout */}
        <aside className="lg:col-span-4">
          <form
            onSubmit={handleInitiateBooking}
            className="sticky top-24 rounded-3xl border border-[#C88A3B]/60 bg-[#2A160E] p-6 text-[#FAF4E8] shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#52301E] pb-4">
              <div>
                <p className="text-[11px] font-semibold tracking-widest text-[#DFB16B] uppercase">
                  Steps 6 – 8
                </p>
                <h2 className="font-serif-display text-2xl font-bold">Ticket &amp; Payment Summary</h2>
              </div>
              <Ticket className="h-6 w-6 text-[#DFB16B]" />
            </div>

            <div className="mt-4 space-y-2 border-b border-[#52301E] pb-4 text-xs sm:text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-[#D4BC9C]">Movie</span>
                <span className="text-right font-semibold text-[#FAF4E8]">
                  {selectedMovie.title} ({selectedMovie.language})
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#D4BC9C]">Theatre</span>
                <span className="text-right font-medium text-[#FAF4E8]">{selectedTheatre?.name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#D4BC9C]">Date &amp; Showtime</span>
                <span className="text-right font-medium text-[#FAF4E8]">
                  {selectedDateObj.fullLabel} &middot; {selectedShowtime?.time}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#D4BC9C]">Seats ({selectedSeats.length})</span>
                <span className="font-mono-ticket text-right font-bold text-[#DFB16B]">
                  {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'Select seats'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#D4BC9C]">Payment Method</span>
                <span className="text-right font-medium text-[#FAF4E8]">
                  {paymentGroup} &middot; {paymentProvider}
                </span>
              </div>
            </div>

            {/* STEP 7: Coupon Application */}
            <div className="mt-4 border-b border-[#52301E] pb-4">
              <label htmlFor="booking-coupon" className="flex items-center gap-1.5 text-xs font-semibold text-[#DFB16B]">
                <Tag className="h-3.5 w-3.5" />
                <span>7. Apply Coupon Code</span>
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="booking-coupon"
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="FIRST50 / MOVIE20"
                  className="font-mono-ticket w-full rounded-xl border border-[#5C3622] bg-[#3A2014] px-3 py-2 text-xs text-[#FAF4E8] placeholder:text-[#A98D70] focus:border-[#DFB16B] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={validatingCoupon}
                  onClick={() => handleApplyCoupon()}
                  className="shrink-0 rounded-xl bg-[#C88A3B] px-4 py-2 text-xs font-bold text-[#24120B] transition-colors hover:bg-[#DFB16B] disabled:opacity-60"
                >
                  {validatingCoupon ? '...' : 'Apply'}
                </button>
              </div>
              {couponError && <p className="mt-1.5 text-xs text-[#F2A388]">{couponError}</p>}
              {appliedCoupon && !couponError && (
                <div className="mt-2 flex items-center justify-between rounded-lg bg-[#3A2014] px-2.5 py-1.5 text-xs text-[#DFB16B]">
                  <span>
                    Applied <strong>{appliedCoupon.code}</strong> (-₹{appliedCoupon.discountAmount.toFixed(2)})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedCoupon(null);
                      setCouponInput('');
                    }}
                    className="text-[#EAD8BE] hover:text-white"
                    aria-label="Remove coupon"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {coupons.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCouponInput(c.code);
                      handleApplyCoupon(c.code);
                    }}
                    className="font-mono-ticket rounded-md border border-[#5C3622] bg-[#361D12] px-2 py-0.5 text-[10px] text-[#EAD8BE] hover:border-[#DFB16B]"
                  >
                    {c.code}
                  </button>
                ))}
              </div>
            </div>

            {/* Selected Snacks Breakdown inside Checkout Summary */}
            {selectedSnackEntries.length > 0 && (
              <div className="mt-4 border-b border-[#52301E] pb-4">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#DFB16B]">
                  <span className="flex items-center gap-1.5">
                    <ShoppingBag className="h-3.5 w-3.5" />
                    <span>Snacks &amp; Beverages ({selectedSnackEntries.reduce((s, e) => s + e.quantity, 0)})</span>
                  </span>
                  <span className="font-mono-ticket">₹{pricing.snacksAmount.toFixed(2)}</span>
                </div>
                <div className="max-h-36 space-y-2 overflow-y-auto pr-1 text-xs">
                  {selectedSnackEntries.map(({ snack, quantity, subtotal }) => (
                    <div
                      key={snack.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#361D12] px-2.5 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-[#FAF4E8]">{snack.name}</p>
                        <p className="font-mono-ticket text-[10px] text-[#D4BC9C]">
                          ₹{snack.price} &times; {quantity} = ₹{subtotal.toFixed(2)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onUpdateSnackQty(snack.id, quantity - 1)}
                          aria-label={`Decrease ${snack.name}`}
                          className="flex h-5 w-5 items-center justify-center rounded bg-[#4B2919] text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateSnackQty(snack.id, Math.min(10, quantity + 1))}
                          aria-label={`Increase ${snack.name}`}
                          className="flex h-5 w-5 items-center justify-center rounded bg-[#4B2919] text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveSnack(snack.id)}
                          aria-label={`Remove ${snack.name}`}
                          className="flex h-5 w-5 items-center justify-center rounded text-[#F2A388] hover:bg-[#5E2818]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Price Breakdown */}
            <div className="mt-4 space-y-2 border-b border-[#52301E] pb-4 text-sm">
              <div className="flex justify-between text-[#EAD8BE]">
                <span>Original Ticket Price ({pricing.seatTierSummary || '0'})</span>
                <span className="font-mono-ticket">₹{pricing.originalAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[#EAD8BE]">
                <span>Convenience Fee</span>
                <span className="font-mono-ticket">₹{pricing.convenienceFee.toFixed(2)}</span>
              </div>
              {pricing.snacksAmount > 0 && (
                <div className="flex justify-between text-[#EAD8BE]">
                  <span>Snacks &amp; Beverages</span>
                  <span className="font-mono-ticket">₹{pricing.snacksAmount.toFixed(2)}</span>
                </div>
              )}
              {pricing.discountAmount > 0 && (
                <div className="flex justify-between text-[#DFB16B]">
                  <span>Coupon Discount ({appliedCoupon?.code})</span>
                  <span className="font-mono-ticket">-₹{pricing.discountAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-base font-bold text-[#FAF4E8]">
                <span>Final Payable Amount</span>
                <span className="font-mono-ticket text-lg text-[#DFB16B]">
                  ₹{pricing.finalAmount.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Customer Authentication Gate or Guest Confirmation Details */}
            {!currentUser ? (
              <div className="mt-4 rounded-2xl border border-[#C88A3B]/45 bg-[#361D12] p-4 text-center">
                <p className="text-xs leading-relaxed text-[#EAD8BE]">
                  Sign in or register as a customer to apply coupons, lock seats, and receive your booking confirmation email.
                </p>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="mt-3 w-full rounded-full bg-[#C88A3B] py-2.5 text-xs font-bold text-[#24120B] hover:bg-[#DFB16B]"
                >
                  Sign In / Register to Book
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                <p className="text-xs font-semibold tracking-wider text-[#DFB16B] uppercase">
                  Ticket Delivery Details
                </p>
                <input
                  type="text"
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full rounded-xl border border-[#5C3622] bg-[#3A2014] px-3.5 py-2 text-sm text-[#FAF4E8] placeholder:text-[#A98D70] focus:border-[#DFB16B] focus:outline-none"
                />
                <input
                  type="email"
                  required
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  placeholder="Registered Email (for confirmation email)"
                  className="w-full rounded-xl border border-[#5C3622] bg-[#3A2014] px-3.5 py-2 text-sm text-[#FAF4E8] placeholder:text-[#A98D70] focus:border-[#DFB16B] focus:outline-none"
                />
                <input
                  type="tel"
                  required
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder="Mobile Number"
                  className="w-full rounded-xl border border-[#5C3622] bg-[#3A2014] px-3.5 py-2 text-sm text-[#FAF4E8] placeholder:text-[#A98D70] focus:border-[#DFB16B] focus:outline-none"
                />

                {formError && (
                  <p role="alert" className="rounded-lg bg-[#5E2818] px-3 py-2 text-xs text-[#FCD7C4]">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={processingPayment || selectedSeats.length === 0}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#DFB16B] to-[#C88A3B] py-3.5 text-sm font-bold tracking-wide text-[#24120B] shadow-lg transition-all hover:from-[#ECC282] hover:to-[#D69645] disabled:opacity-55"
                >
                  <CreditCard className="h-4 w-4" />
                  <span>
                    {processingPayment
                      ? 'Initiating Payment...'
                      : `Pay ₹${pricing.finalAmount.toFixed(2)} & Confirm`}
                  </span>
                </button>
              </div>
            )}
          </form>
        </aside>
      </div>

      {/* Razorpay Sandbox Checkout Verification Modal */}
      {sandboxModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#190C06]/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Razorpay Sandbox Checkout"
        >
          <div className="w-full max-w-md overflow-hidden rounded-3xl border-2 border-[#C88A3B] bg-[#FAF4E8] shadow-2xl">
            <div className="flex items-center justify-between bg-[#26140C] px-6 py-4 text-[#FAF4E8]">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-[#DFB16B]" />
                <div>
                  <h3 className="font-serif-display text-lg font-bold">Razorpay Sandbox Checkout</h3>
                  <p className="text-[11px] text-[#DFB16B]">Test Mode &middot; Order {sandboxModal.orderId}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSandboxCancel}
                aria-label="Cancel payment"
                className="rounded-full p-1 text-[#EAD8BE] hover:bg-[#3F2316]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6">
              <div className="rounded-2xl border border-[#D8C19F] bg-[#F5EBD9] p-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#6B4A35]">Movie</span>
                  <span className="font-bold text-[#2C1810]">{selectedMovie.title}</span>
                </div>
                <div className="mt-1.5 flex justify-between">
                  <span className="text-[#6B4A35]">Payment Method</span>
                  <span className="font-semibold text-[#2C1810]">
                    {paymentGroup} ({paymentProvider})
                  </span>
                </div>
                <div className="mt-1.5 flex justify-between">
                  <span className="text-[#6B4A35]">Seats</span>
                  <span className="font-mono-ticket font-bold text-[#8C521E]">{selectedSeats.join(', ')}</span>
                </div>
                {pricing.snacksAmount > 0 && (
                  <div className="mt-1.5 flex justify-between">
                    <span className="text-[#6B4A35]">Snacks &amp; Beverages</span>
                    <span className="font-mono-ticket font-semibold text-[#2C1810]">
                      ₹{pricing.snacksAmount.toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="mt-3 flex justify-between border-t border-[#D8C19F] pt-2.5 text-base font-bold text-[#2C1810]">
                  <span>Payable Total</span>
                  <span className="font-mono-ticket text-lg text-[#8C521E]">
                    ₹{sandboxModal.finalAmount.toFixed(2)}
                  </span>
                </div>
              </div>

              <p className="mt-4 text-xs leading-relaxed text-[#5B3C2B]">
                In test/sandbox mode, no real funds are debited and no raw card or UPI credentials are saved. Authorize below to complete server-side signature verification and dispatch your confirmation email.
              </p>

              <div className="mt-6 flex gap-3">
                <button
                  type="button"
                  onClick={handleSandboxCancel}
                  className="flex-1 rounded-full border border-[#8C521E] py-2.5 text-xs font-semibold text-[#3A2014] hover:bg-[#EFE2CA]"
                >
                  Cancel Payment
                </button>
                <button
                  type="button"
                  disabled={processingPayment}
                  onClick={handleSandboxAuthorize}
                  className="flex-1 rounded-full bg-[#3A2014] py-2.5 text-xs font-bold text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B] disabled:opacity-60"
                >
                  {processingPayment ? 'Verifying...' : 'Authorize Test Payment'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
