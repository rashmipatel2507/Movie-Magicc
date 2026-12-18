import React, { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Copy,
  Film,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  Ticket,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { AuthUser, BookingRecord, Coupon, Theatre } from '../types/cinema';

interface OffersViewProps {
  coupons: Coupon[];
  onApplyOfferAndBook: (coupon: Coupon) => void;
  onBackHome: () => void;
}

export const OffersView: React.FC<OffersViewProps> = ({
  coupons,
  onApplyOfferAndBook,
  onBackHome,
}) => {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleCopy = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <section className="mx-auto max-w-[1180px] px-5 py-10 sm:px-8">
      <button
        type="button"
        onClick={onBackHome}
        className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[#6E4427] transition-colors hover:text-[#2C1810]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to Home</span>
      </button>

      <div className="mb-8 rounded-3xl bg-gradient-to-r from-[#2D170E] to-[#4A2717] p-8 text-[#FAF4E8] shadow-lg">
        <div className="flex items-center gap-2.5 text-xs font-semibold tracking-widest text-[#DFB16B] uppercase">
          <Sparkles className="h-4 w-4" />
          <span>MovieBook Privileges</span>
        </div>
        <h1 className="font-serif-display mt-2 text-3xl font-bold sm:text-4xl">
          Exclusive Cinema Coupons &amp; Offers
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#EAD8BE] sm:text-base">
          Apply any active promo code during checkout. All discounts, minimum booking limits, and usage rules are verified directly on our server.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {coupons.map((coupon) => {
          const badge =
            coupon.discountType === 'percent'
              ? `${coupon.discountValue}% OFF`
              : `₹${coupon.discountValue} OFF`;
          return (
            <div
              key={coupon.id}
              className="flex flex-col justify-between rounded-2xl border border-[#D8C19F] bg-[#FAF4E8] p-5 shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-[#8C521E]">
                  <span>{badge}</span>
                  <span>Min ₹{coupon.minAmount}</span>
                </div>
                <h2 className="font-serif-display mt-2.5 text-lg font-bold text-[#2C1810]">
                  {coupon.title}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[#5B3C2B]">
                  {coupon.description}
                </p>
                <p className="mt-2 text-[11px] text-[#7A563E]">
                  Expires: {coupon.expiryDate} &middot; Limit {coupon.maxUsesPerUser}× per user
                </p>
              </div>

              <div className="mt-5 space-y-2.5 border-t border-[#E6D4B8] pt-4">
                <div className="flex items-center justify-between rounded-xl border border-dashed border-[#C88A3B] bg-[#F5EBD9] px-3 py-2">
                  <span className="font-mono-ticket text-xs font-bold tracking-wider text-[#2C1810]">
                    {coupon.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(coupon.code)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#7A4419] hover:text-[#2C1810]"
                  >
                    {copiedCode === coupon.code ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onApplyOfferAndBook(coupon)}
                  className="w-full rounded-xl bg-[#3A2014] py-2.5 text-xs font-semibold text-[#FAF4E8] transition-colors hover:bg-[#C88A3B] hover:text-[#24120B]"
                >
                  Use Offer &amp; Book
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export const AboutView: React.FC<{ theatres: Theatre[]; onExploreMovies: () => void }> = ({
  theatres,
  onExploreMovies,
}) => {
  return (
    <section className="mx-auto max-w-[1140px] px-5 py-10 sm:px-8">
      <div className="overflow-hidden rounded-3xl border border-[#D8C19F] bg-[#FAF4E8] shadow-md">
        <div className="bg-gradient-to-br from-[#2B160E] via-[#3A2014] to-[#24120B] px-8 py-12 text-[#FAF4E8]">
          <h1 className="font-serif-display text-3xl font-bold sm:text-4xl">About MovieBook</h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#EAD8BE]">
            MovieBook is a full-stack cinema ticket reservation platform built for film enthusiasts across Telugu, Hindi, Tamil, Malayalam, Kannada, and English cinema—pairing warm picture-palace hospitality with instant seat selection and verified digital ticketing.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 p-8 md:grid-cols-3">
          <div>
            <h2 className="font-serif-display text-lg font-bold text-[#2C1810]">
              Multi-Language Cinema
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5B3C2B]">
              Browse over 30 curated films across Indian and international cinema with instant filters for language, genre, rating, and release year.
            </p>
          </div>
          <div>
            <h2 className="font-serif-display text-lg font-bold text-[#2C1810]">
              Real-Time Seat Locking
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5B3C2B]">
              Every seat reservation is protected by atomic server-side locking so two guests can never accidentally book the same seat for a showtime.
            </p>
          </div>
          <div>
            <h2 className="font-serif-display text-lg font-bold text-[#2C1810]">
              Verified Payments &amp; E-Tickets
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5B3C2B]">
              Pay effortlessly via UPI, Cards, or Net Banking through Razorpay sandbox verification and receive instant HTML ticket confirmations by email.
            </p>
          </div>
        </div>

        <div className="border-t border-[#E6D4B8] bg-[#F2E5CE] px-8 py-6">
          <h3 className="font-serif-display text-lg font-bold text-[#2C1810]">Partner Theatres</h3>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {theatres.map((t) => (
              <div key={t.id} className="rounded-xl border border-[#D8C19F] bg-[#FAF4E8] p-4">
                <p className="font-serif-display text-sm font-bold text-[#2C1810]">{t.name}</p>
                <p className="mt-1 text-xs text-[#6B4A35]">{t.location}</p>
                <p className="mt-2 text-xs font-medium text-[#8C521E]">{t.format}</p>
              </div>
            ))}
          </div>
          <div className="mt-6">
            <button
              type="button"
              onClick={onExploreMovies}
              className="rounded-full bg-[#3A2014] px-6 py-2.5 text-sm font-semibold text-[#FAF4E8] transition-colors hover:bg-[#522D1C]"
            >
              Browse All Movies
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export const ContactView: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    setSending(true);
    setError('');
    try {
      await apiFetch('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, message }),
      });
      setSubmitted(true);
      setName('');
      setEmail('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="mx-auto max-w-[1140px] px-5 py-10 sm:px-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="rounded-3xl bg-[#2D170E] p-8 text-[#FAF4E8] lg:col-span-5">
          <h1 className="font-serif-display text-3xl font-bold">Cinema Concierge</h1>
          <p className="mt-3 text-sm leading-relaxed text-[#EAD8BE]">
            Questions about group bookings, private screenings, accessibility seating, or ticket exchanges? Our box-office support desk is here to help.
          </p>

          <div className="mt-8 space-y-5 text-sm">
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#DFB16B]" />
              <div>
                <p className="font-semibold text-[#FAF4E8]">Flagship Box Office</p>
                <p className="text-[#D8C1A2]">240 Velvet Row, Banjara Hills Promenade</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#DFB16B]" />
              <div>
                <p className="font-semibold text-[#FAF4E8]">Support Helpline</p>
                <p className="font-mono-ticket text-[#D8C1A2]">+91 1800-555-0194</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#DFB16B]" />
              <div>
                <p className="font-semibold text-[#FAF4E8]">Support Email</p>
                <p className="text-[#D8C1A2]">support@moviebook.cinema</p>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-[#D8C19F] bg-[#FAF4E8] p-8 shadow-sm lg:col-span-7">
          {submitted ? (
            <div className="flex h-full flex-col items-center justify-center py-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#3A2014] text-[#DFB16B]">
                <Check className="h-7 w-7" />
              </div>
              <h2 className="font-serif-display mt-4 text-2xl font-bold text-[#2C1810]">Message Received</h2>
              <p className="mt-2 max-w-md text-sm text-[#5B3C2B]">
                Thank you for contacting MovieBook. Our support team will reply to your email shortly.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="mt-6 rounded-full bg-[#3A2014] px-6 py-2.5 text-sm font-semibold text-[#FAF4E8]"
              >
                Send Another Inquiry
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="font-serif-display text-2xl font-bold text-[#2C1810]">Send Us a Note</h2>
              {error && <p className="text-xs text-[#8C2F1B]">{error}</p>}
              <div>
                <label htmlFor="contact-name" className="block text-xs font-semibold text-[#4A2E20]">
                  Full Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  className="mt-1.5 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/60 px-4 py-2.5 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="contact-email" className="block text-xs font-semibold text-[#4A2E20]">
                  Email Address
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1.5 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/60 px-4 py-2.5 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="contact-message" className="block text-xs font-semibold text-[#4A2E20]">
                  Message
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Ask about group reservations, refunds, or theatre facilities..."
                  className="mt-1.5 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/60 px-4 py-2.5 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={sending}
                className="rounded-full bg-[#3A2014] px-7 py-3 text-sm font-semibold text-[#FAF4E8] transition-colors hover:bg-[#C88A3B] hover:text-[#24120B] disabled:opacity-60"
              >
                {sending ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};

interface CustomerProfileViewProps {
  user: AuthUser;
  authToken: string;
  bookings: BookingRecord[];
  onProfileUpdated: (updated: AuthUser) => void;
  onCancelBooking: (id: string) => void;
  onExploreMovies: () => void;
  onBackHome: () => void;
}

export const CustomerProfileView: React.FC<CustomerProfileViewProps> = ({
  user,
  authToken,
  bookings,
  onProfileUpdated,
  onCancelBooking,
  onExploreMovies,
  onBackHome,
}) => {
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone || '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [selectedTicket, setSelectedTicket] = useState<BookingRecord | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/auth/profile', {
        method: 'PATCH',
        token: authToken,
        body: JSON.stringify({ name, phone }),
      });
      onProfileUpdated(res.user);
      setSavedMsg('Profile updated successfully.');
    } catch {
      setSavedMsg('Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mx-auto max-w-[1180px] px-5 py-10 sm:px-8">
      <button
        type="button"
        onClick={onBackHome}
        className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[#6E4427] hover:text-[#2C1810]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to Home</span>
      </button>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Customer Profile Card */}
        <div className="rounded-3xl border border-[#D8C19F] bg-[#FAF4E8] p-6 shadow-sm lg:col-span-4">
          <div className="flex items-center gap-3 border-b border-[#E6D4B8] pb-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#3A2014] text-[#DFB16B]">
              <User className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-serif-display text-xl font-bold text-[#2C1810]">Customer Profile</h1>
              <p className="text-xs text-[#6B4A35]">{user.email}</p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#4A2E20]">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3.5 py-2.5 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A2E20]">Phone Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D8C19F] bg-[#F5EBD9]/65 px-3.5 py-2.5 text-sm text-[#2C1810] focus:border-[#8C521E] focus:outline-none"
              />
            </div>
            {savedMsg && <p className="text-xs font-medium text-[#7A4419]">{savedMsg}</p>}
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-full bg-[#3A2014] py-2.5 text-xs font-semibold text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>

        {/* Booking History */}
        <div className="rounded-3xl border border-[#D8C19F] bg-[#FAF4E8] p-6 shadow-sm lg:col-span-8">
          <div className="mb-5 flex items-center justify-between border-b border-[#E6D4B8] pb-4">
            <div className="flex items-center gap-2.5">
              <Ticket className="h-5 w-5 text-[#8C521E]" />
              <h2 className="font-serif-display text-2xl font-bold text-[#2C1810]">Booking History</h2>
            </div>
            <span className="text-xs font-semibold text-[#6B4A35]">{bookings.length} Total Bookings</span>
          </div>

          {bookings.length === 0 ? (
            <div className="py-10 text-center">
              <Film className="mx-auto h-10 w-10 text-[#9C6226]" />
              <p className="font-serif-display mt-3 text-lg font-bold text-[#2C1810]">No Bookings Yet</p>
              <p className="mt-1 text-sm text-[#5B3C2B]">
                Explore Now Showing films to reserve your seats.
              </p>
              <button
                type="button"
                onClick={onExploreMovies}
                className="mt-4 rounded-full bg-[#3A2014] px-6 py-2.5 text-xs font-semibold text-[#FAF4E8]"
              >
                Explore Movies
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {bookings.map((b) => (
                <div
                  key={b.id}
                  className="rounded-2xl border border-[#DEC9A8] bg-[#F5EBD9]/75 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-dashed border-[#CBB18D] pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-ticket text-xs font-bold text-[#8C521E]">
                          {b.booking_ref}
                        </span>
                        <span className="text-xs font-semibold text-[#4A2E20]">
                          &middot; {b.booking_status.toUpperCase()} ({b.payment_status.toUpperCase()})
                        </span>
                      </div>
                      <h3 className="font-serif-display mt-0.5 text-lg font-bold text-[#2C1810]">
                        {b.movie_title} ({b.movie_language})
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-ticket text-base font-bold text-[#2C1810]">
                        ₹{Number(b.final_amount).toFixed(2)}
                      </span>
                      {b.booking_status === 'confirmed' && (
                        <button
                          type="button"
                          onClick={() => onCancelBooking(b.id)}
                          title="Cancel booking"
                          className="rounded-lg p-1.5 text-[#7A4B2A] hover:bg-[#E7D4B6]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-[#4A2E20] sm:grid-cols-3">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#9C6226]" />
                      <span className="truncate">{b.theatre_name}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[#9C6226]" />
                      <span>{b.date_label}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-[#9C6226]" />
                      <span>{b.showtime_time} &middot; {b.format}</span>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#5B3C2B]">
                      Seats: <strong className="font-mono-ticket text-[#2C1810]">{b.seats.join(', ')}</strong>
                      {Number(b.snacks_amount || 0) > 0 && b.snack_items && b.snack_items.length > 0
                        ? ` · Snacks: ₹${Number(b.snacks_amount).toFixed(2)} (${b.snack_items.reduce((acc, s) => acc + s.quantity, 0)} items)`
                        : ''}
                      {b.coupon_code ? ` · Coupon: ${b.coupon_code} (-₹${Number(b.discount_amount).toFixed(2)})` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedTicket(b)}
                      className="font-bold text-[#7A4419] underline hover:text-[#2C1810]"
                    >
                      View Ticket Details
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Ticket Details & Email Modal */}
      {selectedTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#190C06]/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#C88A3B] bg-[#FAF4E8] shadow-2xl">
            <div className="flex items-center justify-between bg-[#26140C] px-6 py-4 text-[#FAF4E8]">
              <div>
                <h3 className="font-serif-display text-lg font-bold">
                  Ticket {selectedTicket.booking_ref}
                </h3>
                <p className="text-xs text-[#DFB16B]">
                  {selectedTicket.movie_title} &middot; {selectedTicket.payment_reference}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="rounded-full p-1 text-[#EAD8BE] hover:bg-[#3F2316]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6">
              {selectedTicket.email_html ? (
                <iframe
                  title="Booking Ticket Confirmation"
                  srcDoc={selectedTicket.email_html}
                  sandbox=""
                  className="h-[460px] w-full rounded-xl border border-[#D8C19F] bg-white"
                />
              ) : (
                <div className="space-y-2 text-sm text-[#2C1810]">
                  <p><strong>Movie:</strong> {selectedTicket.movie_title}</p>
                  <p><strong>Theatre:</strong> {selectedTicket.theatre_name}</p>
                  <p><strong>Date &amp; Time:</strong> {selectedTicket.date_label} · {selectedTicket.showtime_time}</p>
                  <p><strong>Seats:</strong> {selectedTicket.seats.join(', ')}</p>
                  <p><strong>Paid:</strong> ₹{Number(selectedTicket.final_amount).toFixed(2)}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
