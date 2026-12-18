import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import {
  type AuthedRequest,
  createSessionToken,
  getAdminEmail,
  hashPassword,
  isAdminConfigured,
  requireAdmin,
  requireAuth,
  verifyAdminCredentials,
  verifyPassword,
} from './server/auth.ts';
import { db, initDatabase } from './server/db.ts';
import { sendBookingConfirmationEmail, sendPasswordResetEmail } from './server/email.ts';
import { createPaymentOrder, verifyRazorpayOrSandboxPayment } from './server/payment.ts';
import {
  POSTERS_DIR,
  getPosterProviderStatus,
  saveUploadedPosterDataUri,
  syncAllMoviePosters,
  syncSingleMoviePoster,
} from './server/posters.ts';

dotenv.config();
initDatabase();

const PORT = Number(process.env.PORT) || 3000;
const ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'] as const;
const COLS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

function getSeatTier(row: string): { name: string; extra: number } {
  if (row === 'F' || row === 'G') return { name: 'VIP Recliner', extra: 120 };
  if (row === 'C' || row === 'D' || row === 'E') return { name: 'Executive', extra: 50 };
  return { name: 'Classic', extra: 0 };
}

function getDeterministicOccupiedSeats(seedKey: string): string[] {
  let hash = 0;
  for (let i = 0; i < seedKey.length; i++) {
    hash = (hash * 31 + seedKey.charCodeAt(i)) >>> 0;
  }
  const allSeats: string[] = [];
  for (const r of ROWS) {
    for (const c of COLS) {
      allSeats.push(`${r}${c}`);
    }
  }
  const count = 8 + (hash % 8);
  const occupied = new Set<string>();
  for (let i = 0; i < count; i++) {
    hash = (hash * 1664525 + 1013904223) >>> 0;
    occupied.add(allSeats[hash % allSeats.length]);
  }
  return Array.from(occupied);
}

function isSafePosterOrTrailerUrl(url: string, allowDataImage: boolean): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/api/posters/')) return true;
  if (allowDataImage && /^data:image\/(png|jpeg|jpg|webp);base64,[a-zA-Z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 2_800_000;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

interface MovieRow {
  id: string;
  title: string;
  language: string;
  genres: string;
  duration: string;
  rating: number;
  release_year: number;
  release_date: string;
  status: string;
  is_trending: number;
  is_top_rated: number;
  is_popular: number;
  certificate: string;
  director: string;
  synopsis: string;
  poster_url: string;
  tmdb_id?: string;
  poster_source?: string;
  poster_synced_at?: string;
  trailer_url: string;
  artwork_variant: string;
  base_price: number;
  featured_order: number;
  created_at: string;
}

function mapMovieRow(row: MovieRow) {
  return {
    id: row.id,
    title: row.title,
    language: row.language,
    genres: JSON.parse(row.genres) as string[],
    duration: row.duration,
    rating: Number(row.rating),
    releaseYear: row.release_year,
    releaseDate: row.release_date,
    status: row.status as 'now_showing' | 'coming_soon' | 'upcoming_uncertain',
    isTrending: Boolean(row.is_trending),
    isTopRated: Boolean(row.is_top_rated),
    isPopular: Boolean(row.is_popular),
    certificate: row.certificate,
    director: row.director,
    synopsis: row.synopsis,
    posterUrl: row.poster_url || undefined,
    tmdbId: row.tmdb_id || undefined,
    posterSource: row.poster_source || undefined,
    posterSyncedAt: row.poster_synced_at || undefined,
    trailerUrl: row.trailer_url || undefined,
    artworkVariant: row.artwork_variant || undefined,
    basePrice: row.base_price,
    featuredOrder: row.featured_order,
  };
}

const SNACK_CATEGORIES = ['Popcorn', 'Beverages', 'Quick Bites', 'Combos'] as const;

interface SnackRow {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  image_url: string;
  is_available: number;
  sort_order: number;
  created_at: string;
}

function mapSnackRow(row: SnackRow) {
  return {
    id: row.id,
    name: row.name,
    category: row.category as (typeof SNACK_CATEGORIES)[number],
    description: row.description,
    price: Number(row.price),
    imageUrl: row.image_url,
    isAvailable: Boolean(row.is_available),
    sortOrder: row.sort_order,
  };
}

interface CouponRow {
  id: string;
  code: string;
  title: string;
  description: string;
  discount_type: 'percent' | 'flat';
  discount_value: number;
  max_discount: number;
  min_amount: number;
  expiry_date: string;
  max_uses_per_user: number;
  is_active: number;
  created_at: string;
}

function evaluateCouponForUser(codeRaw: string, orderAmount: number, userId: string) {
  const code = codeRaw.trim().toUpperCase();
  if (!code) {
    return { valid: false as const, error: 'Please enter a coupon code.' };
  }
  const coupon = db.prepare('SELECT * FROM coupons WHERE UPPER(code) = ?').get(code) as unknown as
    | CouponRow
    | undefined;
  if (!coupon) {
    return { valid: false as const, error: 'Coupon code not found.' };
  }
  if (!coupon.is_active) {
    return { valid: false as const, error: 'This coupon is currently inactive.' };
  }
  const todayIso = new Date().toISOString().split('T')[0];
  if (coupon.expiry_date < todayIso) {
    return { valid: false as const, error: `Coupon ${coupon.code} expired on ${coupon.expiry_date}.` };
  }
  if (orderAmount < coupon.min_amount) {
    return {
      valid: false as const,
      error: `Minimum ticket subtotal of ₹${coupon.min_amount} required for ${coupon.code}.`,
    };
  }

  const usedCountRow = db
    .prepare(
      `SELECT COUNT(*) as c FROM bookings
       WHERE user_id = ? AND UPPER(coupon_code) = ? AND booking_status = 'confirmed' AND payment_status = 'paid'`
    )
    .get(userId, code) as { c: number };

  if (usedCountRow.c >= coupon.max_uses_per_user) {
    return {
      valid: false as const,
      error: `You have already reached the usage limit (${coupon.max_uses_per_user}) for ${coupon.code}.`,
    };
  }

  let discount = 0;
  if (coupon.discount_type === 'percent') {
    discount = Math.round((orderAmount * coupon.discount_value) / 100);
    if (coupon.max_discount > 0) {
      discount = Math.min(discount, coupon.max_discount);
    }
  } else {
    discount = Math.min(orderAmount, coupon.discount_value);
  }

  discount = Math.max(0, Number(discount.toFixed(2)));
  return {
    valid: true as const,
    coupon: {
      id: coupon.id,
      code: coupon.code,
      title: coupon.title,
      description: coupon.description,
      discountType: coupon.discount_type,
      discountValue: coupon.discount_value,
      maxDiscount: coupon.max_discount,
      minAmount: coupon.min_amount,
      expiryDate: coupon.expiry_date,
    },
    discountAmount: discount,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, status: 'healthy', timestamp: new Date().toISOString() });
  });

  // --- AUTH ROUTES ---
  app.get('/api/auth/admin-status', (_req, res) => {
    res.json({
      configured: isAdminConfigured(),
      adminEmailHint: getAdminEmail(),
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const { name, email, phone, password, confirmPassword } = req.body as {
      name?: string;
      email?: string;
      phone?: string;
      password?: string;
      confirmPassword?: string;
    };

    if (!name?.trim() || !email?.trim() || !password) {
      res.status(400).json({ error: 'Name, email, and password are required.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (cleanEmail === getAdminEmail()) {
      res.status(403).json({ error: 'This email address is reserved and cannot be registered as a customer.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const id = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    db.prepare(
      `INSERT INTO users (id, name, email, phone, password_hash, role, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'customer', 'active', ?)`
    ).run(id, name.trim(), cleanEmail, (phone ?? '').trim(), passwordHash, now);

    const user = { id, name: name.trim(), email: cleanEmail, role: 'customer' as const };
    const token = createSessionToken(user);
    res.status(201).json({ token, user: { ...user, phone: (phone ?? '').trim() } });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email?.trim() || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail === getAdminEmail()) {
      res.status(403).json({ error: 'Please sign in through the dedicated Admin Portal.' });
      return;
    }

    const userRow = db
      .prepare('SELECT id, name, email, phone, password_hash, role, status FROM users WHERE email = ?')
      .get(cleanEmail) as
      | {
          id: string;
          name: string;
          email: string;
          phone: string;
          password_hash: string;
          role: string;
          status: string;
        }
      | undefined;

    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (userRow.status !== 'active') {
      res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
      return;
    }

    const user = {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      role: 'customer' as const,
    };
    const token = createSessionToken(user);
    res.json({ token, user: { ...user, phone: userRow.phone } });
  });

  // One-time Admin Setup (only when ADMIN_PASSWORD env var is empty & no hash claimed yet)
  app.post('/api/auth/admin/setup', (req, res) => {
    if (isAdminConfigured()) {
      res.status(403).json({ error: 'Admin account is already configured.' });
      return;
    }
    const { email, password, confirmPassword } = req.body as {
      email?: string;
      password?: string;
      confirmPassword?: string;
    };
    const expectedEmail = getAdminEmail();
    if (!email || email.trim().toLowerCase() !== expectedEmail) {
      res.status(400).json({ error: `Admin email must match configured email (${expectedEmail}).` });
      return;
    }
    if (!password || password.length < 8) {
      res.status(400).json({ error: 'Admin password must be at least 8 characters.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const hash = hashPassword(password);
    db.prepare(
      `INSERT INTO admin_config (id, email, password_hash, claimed_at)
       VALUES (1, ?, ?, ?)`
    ).run(expectedEmail, hash, new Date().toISOString());

    const adminUser = {
      id: 'admin-1',
      name: 'Cinema Administrator',
      email: expectedEmail,
      role: 'admin' as const,
    };
    const token = createSessionToken(adminUser);
    res.status(201).json({ token, user: adminUser });
  });

  app.post('/api/auth/admin/login', (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!isAdminConfigured()) {
      res.status(409).json({ error: 'Admin password is not configured yet. Complete first-time admin setup.' });
      return;
    }
    if (!email?.trim() || !password) {
      res.status(400).json({ error: 'Admin email and password are required.' });
      return;
    }
    if (!verifyAdminCredentials(email, password)) {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }
    const adminUser = {
      id: 'admin-1',
      name: 'Cinema Administrator',
      email: getAdminEmail(),
      role: 'admin' as const,
    };
    const token = createSessionToken(adminUser);
    res.json({ token, user: adminUser });
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    const { email } = req.body as { email?: string };
    if (!email?.trim()) {
      res.status(400).json({ error: 'Please enter your registered email address.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const userRow = db
      .prepare('SELECT id, name, email FROM users WHERE email = ?')
      .get(cleanEmail) as { id: string; name: string; email: string } | undefined;

    if (!userRow) {
      res.json({
        message: 'If an account matches that email, a 6-digit password reset code has been dispatched.',
      });
      return;
    }

    const resetCode = String(crypto.randomInt(100000, 999999));
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    db.prepare(
      `INSERT INTO password_resets (id, user_id, email, reset_code, expires_at, used)
       VALUES (?, ?, ?, ?, ?, 0)`
    ).run(`rst_${crypto.randomBytes(6).toString('hex')}`, userRow.id, cleanEmail, resetCode, expiresAt);

    const dispatch = await sendPasswordResetEmail(cleanEmail, userRow.name, resetCode);
    res.json({
      message: 'A 6-digit password reset code has been sent to your email.',
      ...(dispatch.mode === 'preview' ? { previewCode: resetCode } : {}),
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const { email, resetCode, newPassword, confirmPassword } = req.body as {
      email?: string;
      resetCode?: string;
      newPassword?: string;
      confirmPassword?: string;
    };
    if (!email?.trim() || !resetCode?.trim() || !newPassword) {
      res.status(400).json({ error: 'Email, reset code, and new password are required.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const resetRow = db
      .prepare(
        `SELECT id, user_id, expires_at FROM password_resets
         WHERE email = ? AND reset_code = ? AND used = 0
         ORDER BY expires_at DESC LIMIT 1`
      )
      .get(cleanEmail, resetCode.trim()) as { id: string; user_id: string; expires_at: string } | undefined;

    if (!resetRow || resetRow.expires_at < new Date().toISOString()) {
      res.status(400).json({ error: 'Invalid or expired reset code.' });
      return;
    }

    const hash = hashPassword(newPassword);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, resetRow.user_id);
    db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(resetRow.id);

    res.json({ message: 'Password updated successfully. You may now sign in.' });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (req.user.role === 'customer') {
      const row = db
        .prepare('SELECT id, name, email, phone, created_at FROM users WHERE id = ?')
        .get(req.user.id) as { id: string; name: string; email: string; phone: string; created_at: string } | undefined;
      res.json({ user: row ? { ...row, role: 'customer' } : req.user });
      return;
    }
    res.json({ user: req.user });
  });

  app.patch('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
    if (!req.user || req.user.role !== 'customer') {
      res.status(403).json({ error: 'Customer account required.' });
      return;
    }
    const { name, phone } = req.body as { name?: string; phone?: string };
    if (!name?.trim()) {
      res.status(400).json({ error: 'Name is required.' });
      return;
    }
    db.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').run(
      name.trim(),
      (phone ?? '').trim(),
      req.user.id
    );
    res.json({
      user: {
        id: req.user.id,
        name: name.trim(),
        email: req.user.email,
        phone: (phone ?? '').trim(),
        role: 'customer',
      },
    });
  });

  // --- POSTER IMAGE STATIC ROUTE & RETRY ---
  app.get('/api/posters/:filename', (req, res) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid poster filename.' });
      return;
    }
    const targetPath = path.resolve(POSTERS_DIR, filename);
    if (!targetPath.startsWith(POSTERS_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Poster not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(targetPath);
  });

  app.post('/api/movies/:id/retry-poster', async (req, res) => {
    const id = String(req.params.id || '');
    try {
      const result = await syncSingleMoviePoster(id, { apply: true });
      const updated = db.prepare('SELECT * FROM movies WHERE id = ?').get(id) as unknown as MovieRow;
      res.json({
        posterUrl: result.savedPosterUrl,
        source: result.candidate.source,
        movie: mapMovieRow(updated),
      });
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : 'Unable to fetch poster.',
      });
    }
  });

  // --- PUBLIC CATALOG & SHOWS ---
  app.get('/api/movies', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM movies ORDER BY featured_order ASC, created_at DESC')
      .all() as unknown as MovieRow[];
    res.json({ movies: rows.map(mapMovieRow) });
  });

  app.get('/api/theatres', (_req, res) => {
    const rows = db.prepare('SELECT * FROM theatres').all() as Array<{
      id: string;
      name: string;
      location: string;
      distance: string;
      format: string;
      amenities: string;
      price_multiplier: number;
    }>;
    res.json({
      theatres: rows.map((t) => ({
        id: t.id,
        name: t.name,
        location: t.location,
        distance: t.distance,
        format: t.format,
        amenities: JSON.parse(t.amenities) as string[],
        priceMultiplier: t.price_multiplier,
      })),
    });
  });

  app.get('/api/showtimes', (_req, res) => {
    const rows = db.prepare('SELECT * FROM showtimes').all() as Array<{
      id: string;
      time: string;
      label: string;
      format: string;
      price_delta: number;
    }>;
    res.json({
      showtimes: rows.map((s) => ({
        id: s.id,
        time: s.time,
        label: s.label,
        format: s.format,
        priceDelta: s.price_delta,
      })),
    });
  });

  app.get('/api/seats/occupied', (req, res) => {
    const { movieId, theatreId, dateIso, showtimeId } = req.query as {
      movieId?: string;
      theatreId?: string;
      dateIso?: string;
      showtimeId?: string;
    };
    if (!movieId || !theatreId || !dateIso || !showtimeId) {
      res.status(400).json({ error: 'movieId, theatreId, dateIso, and showtimeId are required.' });
      return;
    }

    const baseOccupied = getDeterministicOccupiedSeats(`${movieId}-${theatreId}-${dateIso}-${showtimeId}`);
    const dbLocked = db
      .prepare(
        `SELECT seat_id FROM seat_locks
         WHERE movie_id = ? AND theatre_id = ? AND date_iso = ? AND showtime_id = ?`
      )
      .all(movieId, theatreId, dateIso, showtimeId) as Array<{ seat_id: string }>;

    const combined = Array.from(new Set([...baseOccupied, ...dbLocked.map((r) => r.seat_id)]));
    res.json({ occupiedSeats: combined });
  });

  app.get('/api/coupons', (_req, res) => {
    const todayIso = new Date().toISOString().split('T')[0];
    const rows = db
      .prepare('SELECT * FROM coupons WHERE is_active = 1 AND expiry_date >= ? ORDER BY min_amount ASC')
      .all(todayIso) as unknown as CouponRow[];
    res.json({
      coupons: rows.map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        description: c.description,
        discountType: c.discount_type,
        discountValue: c.discount_value,
        maxDiscount: c.max_discount,
        minAmount: c.min_amount,
        expiryDate: c.expiry_date,
        maxUsesPerUser: c.max_uses_per_user,
      })),
    });
  });

  app.get('/api/snacks', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM snacks WHERE is_available = 1 ORDER BY sort_order ASC, name ASC')
      .all() as unknown as SnackRow[];
    res.json({ snacks: rows.map(mapSnackRow) });
  });

  app.post('/api/coupons/validate', requireAuth, (req: AuthedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Please sign in to apply coupons.' });
      return;
    }
    const { code, ticketSubtotal } = req.body as { code?: string; ticketSubtotal?: number };
    const subtotal = Number(ticketSubtotal || 0);
    if (!code || subtotal <= 0) {
      res.status(400).json({ error: 'Valid coupon code and seat selection are required.' });
      return;
    }
    const result = evaluateCouponForUser(code, subtotal, req.user.id);
    if (!result.valid) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      valid: true,
      coupon: result.coupon,
      discountAmount: result.discountAmount,
    });
  });

  // --- BOOKING & PAYMENT ROUTES ---
  app.post('/api/bookings/initiate', requireAuth, async (req: AuthedRequest, res) => {
    if (!req.user || req.user.role !== 'customer') {
      res.status(403).json({ error: 'Please sign in with a customer account to book tickets.' });
      return;
    }

    const {
      movieId,
      theatreId,
      dateIso,
      dateLabel,
      showtimeId,
      seats,
      snacks,
      couponCode,
      paymentMethod,
      paymentProvider,
      guestName,
      guestEmail,
      guestPhone,
    } = req.body as {
      movieId?: string;
      theatreId?: string;
      dateIso?: string;
      dateLabel?: string;
      showtimeId?: string;
      seats?: string[];
      snacks?: Array<{ id: string; quantity: number }>;
      couponCode?: string;
      paymentMethod?: string;
      paymentProvider?: string;
      guestName?: string;
      guestEmail?: string;
      guestPhone?: string;
    };

    if (!movieId || !theatreId || !dateIso || !dateLabel || !showtimeId || !Array.isArray(seats) || seats.length === 0) {
      res.status(400).json({ error: 'Movie, theatre, date, showtime, and at least one seat are required.' });
      return;
    }
    if (seats.length > 8) {
      res.status(400).json({ error: 'Maximum 8 seats allowed per booking.' });
      return;
    }
    if (!guestName?.trim() || !guestEmail?.trim() || !guestPhone?.trim()) {
      res.status(400).json({ error: 'Guest name, email, and phone number are required.' });
      return;
    }

    const movie = db.prepare('SELECT * FROM movies WHERE id = ?').get(movieId) as unknown as
      | MovieRow
      | undefined;
    if (!movie) {
      res.status(404).json({ error: 'Selected movie not found.' });
      return;
    }
    if (movie.status !== 'now_showing') {
      res.status(400).json({ error: 'Tickets are not yet open for this upcoming movie.' });
      return;
    }

    const theatre = db.prepare('SELECT * FROM theatres WHERE id = ?').get(theatreId) as
      | { id: string; name: string; location: string; price_multiplier: number }
      | undefined;
    const showtime = db.prepare('SELECT * FROM showtimes WHERE id = ?').get(showtimeId) as
      | { id: string; time: string; format: string; price_delta: number }
      | undefined;

    if (!theatre || !showtime) {
      res.status(404).json({ error: 'Selected theatre or showtime not found.' });
      return;
    }

    // Validate seat format
    const validSeatSet = new Set<string>();
    for (const r of ROWS) {
      for (const c of COLS) {
        validSeatSet.add(`${r}${c}`);
      }
    }
    const cleanSeats = Array.from(new Set(seats.map((s) => String(s).trim().toUpperCase())));
    if (cleanSeats.some((s) => !validSeatSet.has(s))) {
      res.status(400).json({ error: 'Invalid seat selection.' });
      return;
    }

    // Validate optional Snacks & Beverages selection against DB
    const snackItems: Array<{
      id: string;
      name: string;
      category: string;
      price: number;
      quantity: number;
      subtotal: number;
      imageUrl: string;
    }> = [];
    let snacksAmount = 0;

    if (Array.isArray(snacks) && snacks.length > 0) {
      const mergedQuantities = new Map<string, number>();
      for (const entry of snacks) {
        if (!entry || typeof entry.id !== 'string') continue;
        const qty = Math.floor(Number(entry.quantity || 0));
        if (qty <= 0) continue;
        if (qty > 10) {
          res.status(400).json({ error: 'Maximum quantity of 10 per snack item allowed.' });
          return;
        }
        mergedQuantities.set(entry.id, Math.min(10, (mergedQuantities.get(entry.id) ?? 0) + qty));
      }

      const snackStmt = db.prepare('SELECT * FROM snacks WHERE id = ?');
      for (const [snackId, qty] of mergedQuantities.entries()) {
        const snackRow = snackStmt.get(snackId) as unknown as SnackRow | undefined;
        if (!snackRow || !snackRow.is_available) {
          res.status(400).json({ error: 'One or more selected snacks are currently unavailable.' });
          return;
        }
        const unitPrice = Number(snackRow.price);
        const subtotal = Number((unitPrice * qty).toFixed(2));
        snacksAmount = Number((snacksAmount + subtotal).toFixed(2));
        snackItems.push({
          id: snackRow.id,
          name: snackRow.name,
          category: snackRow.category,
          price: unitPrice,
          quantity: qty,
          subtotal,
          imageUrl: snackRow.image_url,
        });
      }
    }

    // Server-side authoritative pricing calculation
    const basePerSeat = Math.max(
      120,
      Math.round((movie.base_price + showtime.price_delta) * theatre.price_multiplier)
    );
    let originalAmount = 0;
    const tierCounts: Record<string, number> = {};
    for (const s of cleanSeats) {
      const tier = getSeatTier(s[0]);
      originalAmount += basePerSeat + tier.extra;
      tierCounts[tier.name] = (tierCounts[tier.name] ?? 0) + 1;
    }
    const convenienceFee = Number((cleanSeats.length * 25).toFixed(2));
    const seatTierSummary = Object.entries(tierCounts)
      .map(([name, count]) => `${count}× ${name}`)
      .join(', ');

    let discountAmount = 0;
    let appliedCouponCode = '';
    if (couponCode?.trim()) {
      const couponEval = evaluateCouponForUser(couponCode, originalAmount, req.user.id);
      if (!couponEval.valid) {
        res.status(400).json({ error: couponEval.error });
        return;
      }
      discountAmount = couponEval.discountAmount;
      appliedCouponCode = couponEval.coupon.code;
    }

    const finalAmount = Math.max(
      1,
      Number((originalAmount + convenienceFee + snacksAmount - discountAmount).toFixed(2))
    );
    const bookingId = `bk_${crypto.randomBytes(8).toString('hex')}`;
    const bookingRef = `MB-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const now = new Date().toISOString();

    // Check deterministic baseline occupied seats
    const baselineOccupied = new Set(
      getDeterministicOccupiedSeats(`${movie.id}-${theatre.id}-${dateIso}-${showtime.id}`)
    );
    const conflictBase = cleanSeats.find((s) => baselineOccupied.has(s));
    if (conflictBase) {
      res.status(409).json({ error: `Seat ${conflictBase} is already occupied. Please select different seats.` });
      return;
    }

    // Atomic DB lock & booking insert
    try {
      db.exec('BEGIN IMMEDIATE;');
      const existingLockStmt = db.prepare(
        `SELECT seat_id FROM seat_locks
         WHERE movie_id = ? AND theatre_id = ? AND date_iso = ? AND showtime_id = ? AND seat_id = ?`
      );
      for (const seat of cleanSeats) {
        const locked = existingLockStmt.get(movie.id, theatre.id, dateIso, showtime.id, seat);
        if (locked) {
          db.exec('ROLLBACK;');
          res.status(409).json({
            error: `Seat ${seat} was just booked by another customer. Please choose another seat.`,
          });
          return;
        }
      }

      db.prepare(
        `INSERT INTO bookings (
          id, booking_ref, user_id, movie_id, movie_title, movie_language,
          theatre_id, theatre_name, theatre_location, date_iso, date_label,
          showtime_id, showtime_time, format, seats, seat_count, seat_tier_summary,
          original_amount, convenience_fee, snack_items, snacks_amount, coupon_code, discount_amount, final_amount,
          payment_method, payment_provider, payment_reference, payment_status, booking_status,
          email_sent, email_html, guest_name, guest_email, guest_phone, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'pending', 'pending', 0, '', ?, ?, ?, ?)`
      ).run(
        bookingId,
        bookingRef,
        req.user.id,
        movie.id,
        movie.title,
        movie.language,
        theatre.id,
        theatre.name,
        theatre.location,
        dateIso,
        dateLabel,
        showtime.id,
        showtime.time,
        showtime.format,
        JSON.stringify(cleanSeats),
        cleanSeats.length,
        seatTierSummary,
        originalAmount,
        convenienceFee,
        JSON.stringify(snackItems),
        snacksAmount,
        appliedCouponCode,
        discountAmount,
        finalAmount,
        (paymentMethod ?? 'UPI').trim(),
        (paymentProvider ?? 'Razorpay Sandbox').trim(),
        guestName.trim(),
        guestEmail.trim(),
        guestPhone.trim(),
        now
      );

      const lockInsert = db.prepare(
        `INSERT INTO seat_locks (id, movie_id, theatre_id, date_iso, showtime_id, seat_id, booking_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const seat of cleanSeats) {
        lockInsert.run(
          `sl_${crypto.randomBytes(6).toString('hex')}`,
          movie.id,
          theatre.id,
          dateIso,
          showtime.id,
          seat,
          bookingId,
          now
        );
      }
      db.exec('COMMIT;');
    } catch (err) {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore rollback error
      }
      console.error('Booking lock error:', err);
      res.status(409).json({ error: 'Selected seat is unavailable. Please refresh seats and try again.' });
      return;
    }

    const order = await createPaymentOrder(bookingRef, finalAmount);
    res.status(201).json({
      bookingId,
      bookingRef,
      order,
      pricing: {
        originalAmount,
        convenienceFee,
        snacksAmount,
        snackItems,
        discountAmount,
        finalAmount,
        couponCode: appliedCouponCode,
      },
    });
  });

  app.post('/api/bookings/verify-payment', requireAuth, async (req: AuthedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const {
      bookingId,
      mode,
      orderId,
      paymentId,
      signature,
      sandboxToken,
      paymentMethod,
      paymentProvider,
    } = req.body as {
      bookingId?: string;
      mode?: 'razorpay_test' | 'sandbox';
      orderId?: string;
      paymentId?: string;
      signature?: string;
      sandboxToken?: string;
      paymentMethod?: string;
      paymentProvider?: string;
    };

    if (!bookingId || !mode || !orderId || !paymentId || !signature) {
      res.status(400).json({ error: 'Incomplete payment verification payload.' });
      return;
    }

    const booking = db
      .prepare('SELECT * FROM bookings WHERE id = ? AND user_id = ?')
      .get(bookingId, req.user.id) as Record<string, unknown> | undefined;

    if (!booking) {
      res.status(404).json({ error: 'Booking record not found.' });
      return;
    }
    if (booking.booking_status === 'confirmed' && booking.payment_status === 'paid') {
      res.json({
        verified: true,
        emailSent: Boolean(booking.email_sent),
        emailMode: 'smtp',
        booking: {
          ...booking,
          seats: JSON.parse(String(booking.seats)),
          snack_items: JSON.parse(String(booking.snack_items || '[]')),
        },
      });
      return;
    }

    const amountPaise = Math.max(100, Math.round(Number(booking.final_amount) * 100));
    const verified = verifyRazorpayOrSandboxPayment({
      mode,
      orderId,
      paymentId,
      signature,
      bookingRef: String(booking.booking_ref),
      amountPaise,
      sandboxToken,
    });

    if (!verified) {
      db.prepare("UPDATE bookings SET payment_status = 'failed' WHERE id = ?").run(bookingId);
      db.prepare('DELETE FROM seat_locks WHERE booking_id = ?').run(bookingId);
      res.status(400).json({ error: 'Payment signature verification failed.' });
      return;
    }

    const seatsArr = JSON.parse(String(booking.seats)) as string[];
    const snackItemsArr = JSON.parse(String(booking.snack_items || '[]')) as Array<{
      id: string;
      name: string;
      category: string;
      price: number;
      quantity: number;
      subtotal: number;
    }>;
    const snacksAmount = Number(booking.snacks_amount || 0);
    const finalMethod = (paymentMethod || String(booking.payment_method)).trim();
    const finalProvider = (paymentProvider || String(booking.payment_provider)).trim();

    const emailResult = await sendBookingConfirmationEmail({
      bookingRef: String(booking.booking_ref),
      customerName: String(booking.guest_name),
      customerEmail: String(booking.guest_email),
      movieName: String(booking.movie_title),
      movieLanguage: String(booking.movie_language),
      theatreName: String(booking.theatre_name),
      theatreLocation: String(booking.theatre_location),
      bookingDate: String(booking.date_label),
      showtime: String(booking.showtime_time),
      format: String(booking.format),
      selectedSeats: seatsArr,
      ticketCount: Number(booking.seat_count),
      originalAmount: Number(booking.original_amount),
      convenienceFee: Number(booking.convenience_fee),
      snackItems: snackItemsArr,
      snacksAmount,
      discountApplied: Number(booking.discount_amount),
      couponCode: String(booking.coupon_code || ''),
      finalAmount: Number(booking.final_amount),
      paymentStatus: 'Paid',
      paymentMethod: `${finalMethod} (${finalProvider})`,
      paymentReference: paymentId,
    });

    db.prepare(
      `UPDATE bookings
       SET payment_status = 'paid',
           booking_status = 'confirmed',
           payment_method = ?,
           payment_provider = ?,
           payment_reference = ?,
           email_sent = ?,
           email_html = ?
       WHERE id = ?`
    ).run(finalMethod, finalProvider, paymentId, emailResult.sent ? 1 : 0, emailResult.html, bookingId);

    const updated = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown>;
    res.json({
      verified: true,
      emailSent: emailResult.sent,
      emailMode: emailResult.mode,
      booking: {
        ...updated,
        seats: JSON.parse(String(updated.seats)),
        snack_items: JSON.parse(String(updated.snack_items || '[]')),
      },
    });
  });

  app.post('/api/bookings/:id/cancel-pending', requireAuth, (req: AuthedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const { id } = req.params;
    const booking = db
      .prepare('SELECT id, booking_status FROM bookings WHERE id = ? AND user_id = ?')
      .get(id, req.user.id) as { id: string; booking_status: string } | undefined;

    if (!booking || booking.booking_status !== 'pending') {
      res.json({ ok: true });
      return;
    }
    db.prepare("UPDATE bookings SET booking_status = 'cancelled', payment_status = 'failed' WHERE id = ?").run(id);
    db.prepare('DELETE FROM seat_locks WHERE booking_id = ?').run(id);
    res.json({ ok: true });
  });

  app.get('/api/bookings/my', requireAuth, (req: AuthedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const rows = db
      .prepare(
        `SELECT * FROM bookings
         WHERE user_id = ? AND booking_status != 'pending'
         ORDER BY created_at DESC`
      )
      .all(req.user.id) as Array<Record<string, unknown>>;

    res.json({
      bookings: rows.map((r) => ({
        ...r,
        seats: JSON.parse(String(r.seats)),
        snack_items: JSON.parse(String(r.snack_items || '[]')),
      })),
    });
  });

  app.post('/api/bookings/:id/cancel', requireAuth, (req: AuthedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const { id } = req.params;
    const booking = db
      .prepare('SELECT id FROM bookings WHERE id = ? AND user_id = ?')
      .get(id, req.user.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    db.prepare("UPDATE bookings SET booking_status = 'cancelled' WHERE id = ?").run(id);
    db.prepare('DELETE FROM seat_locks WHERE booking_id = ?').run(id);
    res.json({ ok: true });
  });

  app.post('/api/contact', (req, res) => {
    const { name, email, message } = req.body as { name?: string; email?: string; message?: string };
    if (!name?.trim() || !email?.trim() || !message?.trim()) {
      res.status(400).json({ error: 'Name, email, and message are required.' });
      return;
    }
    db.prepare(
      `INSERT INTO contact_messages (id, name, email, message, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(`msg_${crypto.randomBytes(6).toString('hex')}`, name.trim(), email.trim(), message.trim(), new Date().toISOString());
    res.status(201).json({ ok: true });
  });

  // --- PROTECTED ADMIN ROUTES ---
  app.get('/api/admin/overview', requireAuth, requireAdmin, (_req, res) => {
    const totalMovies = (db.prepare('SELECT COUNT(*) as c FROM movies').get() as { c: number }).c;
    const totalCustomers = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'customer'").get() as { c: number }).c;
    const totalBookings = (
      db.prepare("SELECT COUNT(*) as c FROM bookings WHERE booking_status = 'confirmed'").get() as { c: number }
    ).c;
    const revenueRow = db
      .prepare("SELECT COALESCE(SUM(final_amount), 0) as total FROM bookings WHERE payment_status = 'paid' AND booking_status = 'confirmed'")
      .get() as { total: number };
    const recentBookings = db
      .prepare("SELECT * FROM bookings WHERE booking_status != 'pending' ORDER BY created_at DESC LIMIT 10")
      .all() as Array<Record<string, unknown>>;

    res.json({
      totalMovies,
      totalCustomers,
      totalBookings,
      totalRevenue: Number(revenueRow.total || 0),
      recentBookings: recentBookings.map((b) => ({
        ...b,
        seats: JSON.parse(String(b.seats)),
        snack_items: JSON.parse(String(b.snack_items || '[]')),
      })),
    });
  });

  app.get('/api/admin/movies', requireAuth, requireAdmin, (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM movies ORDER BY featured_order ASC, created_at DESC')
      .all() as unknown as MovieRow[];
    res.json({ movies: rows.map(mapMovieRow) });
  });

  app.post('/api/admin/movies', requireAuth, requireAdmin, async (req, res) => {
    const body = req.body as {
      title?: string;
      language?: string;
      genres?: string[];
      duration?: string;
      rating?: number;
      releaseYear?: number;
      releaseDate?: string;
      status?: 'now_showing' | 'coming_soon' | 'upcoming_uncertain';
      isTrending?: boolean;
      isTopRated?: boolean;
      isPopular?: boolean;
      certificate?: string;
      director?: string;
      synopsis?: string;
      posterUrl?: string;
      trailerUrl?: string;
      basePrice?: number;
    };

    if (!body.title?.trim() || !body.language?.trim() || !Array.isArray(body.genres) || body.genres.length === 0) {
      res.status(400).json({ error: 'Movie title, language, and at least one genre are required.' });
      return;
    }
    if (body.posterUrl && !isSafePosterOrTrailerUrl(body.posterUrl, true)) {
      res.status(400).json({ error: 'Poster must be a valid HTTPS URL or uploaded image file (max 2MB).' });
      return;
    }
    if (body.trailerUrl && !isSafePosterOrTrailerUrl(body.trailerUrl, false)) {
      res.status(400).json({ error: 'Trailer must be a valid HTTP/HTTPS URL.' });
      return;
    }

    const id = `mov_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const minOrderRow = db.prepare('SELECT COALESCE(MIN(featured_order), 1) as m FROM movies').get() as { m: number };
    const featuredOrder = Math.min(0, minOrderRow.m - 1);

    let storedPosterUrl = (body.posterUrl || '').trim();
    let posterSource = storedPosterUrl ? 'manual' : '';
    let posterSyncedAt = storedPosterUrl ? now : '';

    if (storedPosterUrl.startsWith('data:image/')) {
      storedPosterUrl = saveUploadedPosterDataUri(id, storedPosterUrl);
    }

    db.prepare(
      `INSERT INTO movies (
        id, title, language, genres, duration, rating, release_year, release_date,
        status, is_trending, is_top_rated, is_popular, certificate, director, synopsis,
        poster_url, poster_source, poster_synced_at, trailer_url, artwork_variant, base_price, featured_order, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?)`
    ).run(
      id,
      body.title.trim(),
      body.language.trim(),
      JSON.stringify(body.genres),
      (body.duration || '2h 15m').trim(),
      Math.min(5, Math.max(1, Number(body.rating || 4.5))),
      Number(body.releaseYear || 2026),
      (body.releaseDate || '2026-12-15').trim(),
      body.status || 'now_showing',
      body.isTrending ? 1 : 0,
      body.isTopRated ? 1 : 0,
      body.isPopular ? 1 : 0,
      (body.certificate || 'UA').trim(),
      (body.director || '').trim(),
      (body.synopsis || '').trim(),
      storedPosterUrl,
      posterSource,
      posterSyncedAt,
      (body.trailerUrl || '').trim(),
      Math.max(100, Number(body.basePrice || 240)),
      featuredOrder,
      now
    );

    if (!storedPosterUrl) {
      await syncSingleMoviePoster(id, { apply: true }).catch(() => {});
    }

    const created = db.prepare('SELECT * FROM movies WHERE id = ?').get(id) as unknown as MovieRow;
    res.status(201).json({ movie: mapMovieRow(created) });
  });

  app.put('/api/admin/movies/:id', requireAuth, requireAdmin, (req, res) => {
    const id = String(req.params.id || '');
    const existing = db.prepare('SELECT * FROM movies WHERE id = ?').get(id) as unknown as MovieRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Movie not found.' });
      return;
    }

    const body = req.body as {
      title?: string;
      language?: string;
      genres?: string[];
      duration?: string;
      rating?: number;
      releaseYear?: number;
      releaseDate?: string;
      status?: 'now_showing' | 'coming_soon' | 'upcoming_uncertain';
      isTrending?: boolean;
      isTopRated?: boolean;
      isPopular?: boolean;
      certificate?: string;
      director?: string;
      synopsis?: string;
      posterUrl?: string;
      trailerUrl?: string;
      basePrice?: number;
    };

    if (body.posterUrl && !isSafePosterOrTrailerUrl(body.posterUrl, true)) {
      res.status(400).json({ error: 'Poster must be a valid HTTPS URL or uploaded image file (max 2MB).' });
      return;
    }
    if (body.trailerUrl && !isSafePosterOrTrailerUrl(body.trailerUrl, false)) {
      res.status(400).json({ error: 'Trailer must be a valid HTTP/HTTPS URL.' });
      return;
    }

    let nextPosterUrl = body.posterUrl !== undefined ? body.posterUrl.trim() : existing.poster_url;
    let nextPosterSource = existing.poster_source || '';
    let nextPosterSyncedAt = existing.poster_synced_at || '';
    if (body.posterUrl !== undefined && body.posterUrl.trim() !== existing.poster_url) {
      if (nextPosterUrl.startsWith('data:image/')) {
        nextPosterUrl = saveUploadedPosterDataUri(id, nextPosterUrl);
      }
      nextPosterSource = nextPosterUrl ? 'manual' : '';
      nextPosterSyncedAt = nextPosterUrl ? new Date().toISOString() : '';
    }

    db.prepare(
      `UPDATE movies SET
        title = ?, language = ?, genres = ?, duration = ?, rating = ?, release_year = ?, release_date = ?,
        status = ?, is_trending = ?, is_top_rated = ?, is_popular = ?, certificate = ?, director = ?,
        synopsis = ?, poster_url = ?, poster_source = ?, poster_synced_at = ?, trailer_url = ?, base_price = ?
       WHERE id = ?`
    ).run(
      (body.title ?? existing.title).trim(),
      (body.language ?? existing.language).trim(),
      JSON.stringify(body.genres ?? JSON.parse(existing.genres)),
      (body.duration ?? existing.duration).trim(),
      Math.min(5, Math.max(1, Number(body.rating ?? existing.rating))),
      Number(body.releaseYear ?? existing.release_year),
      (body.releaseDate ?? existing.release_date).trim(),
      body.status ?? existing.status,
      body.isTrending !== undefined ? (body.isTrending ? 1 : 0) : existing.is_trending,
      body.isTopRated !== undefined ? (body.isTopRated ? 1 : 0) : existing.is_top_rated,
      body.isPopular !== undefined ? (body.isPopular ? 1 : 0) : existing.is_popular,
      (body.certificate ?? existing.certificate).trim(),
      (body.director ?? existing.director).trim(),
      (body.synopsis ?? existing.synopsis).trim(),
      nextPosterUrl,
      nextPosterSource,
      nextPosterSyncedAt,
      body.trailerUrl !== undefined ? body.trailerUrl.trim() : existing.trailer_url,
      Math.max(100, Number(body.basePrice ?? existing.base_price)),
      id
    );

    const updated = db.prepare('SELECT * FROM movies WHERE id = ?').get(id) as unknown as MovieRow;
    res.json({ movie: mapMovieRow(updated) });
  });

  app.delete('/api/admin/movies/:id', requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;
    const info = db.prepare('DELETE FROM movies WHERE id = ?').run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Movie not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/bookings', requireAuth, requireAdmin, (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM bookings ORDER BY created_at DESC')
      .all() as Array<Record<string, unknown>>;
    res.json({
      bookings: rows.map((b) => ({
        ...b,
        seats: JSON.parse(String(b.seats)),
        snack_items: JSON.parse(String(b.snack_items || '[]')),
      })),
    });
  });

  app.patch('/api/admin/bookings/:id/status', requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;
    const { bookingStatus } = req.body as { bookingStatus?: string };
    if (!bookingStatus || !['confirmed', 'cancelled'].includes(bookingStatus)) {
      res.status(400).json({ error: 'Invalid booking status.' });
      return;
    }
    db.prepare('UPDATE bookings SET booking_status = ? WHERE id = ?').run(bookingStatus, id);
    if (bookingStatus === 'cancelled') {
      db.prepare('DELETE FROM seat_locks WHERE booking_id = ?').run(id);
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/customers', requireAuth, requireAdmin, (_req, res) => {
    const customers = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.phone, u.status, u.created_at,
                COUNT(b.id) as booking_count,
                COALESCE(SUM(CASE WHEN b.payment_status = 'paid' AND b.booking_status = 'confirmed' THEN b.final_amount ELSE 0 END), 0) as total_spent
         FROM users u
         LEFT JOIN bookings b ON u.id = b.user_id AND b.booking_status != 'pending'
         WHERE u.role = 'customer'
         GROUP BY u.id
         ORDER BY u.created_at DESC`
      )
      .all();
    res.json({ customers });
  });

  app.get('/api/admin/customers/:id/bookings', requireAuth, requireAdmin, (req, res) => {
    const rows = db
      .prepare("SELECT * FROM bookings WHERE user_id = ? AND booking_status != 'pending' ORDER BY created_at DESC")
      .all(req.params.id) as Array<Record<string, unknown>>;
    res.json({
      bookings: rows.map((b) => ({
        ...b,
        seats: JSON.parse(String(b.seats)),
        snack_items: JSON.parse(String(b.snack_items || '[]')),
      })),
    });
  });

  app.patch('/api/admin/customers/:id', requireAuth, requireAdmin, (req, res) => {
    const { status } = req.body as { status?: string };
    if (!status || !['active', 'suspended'].includes(status)) {
      res.status(400).json({ error: 'Status must be active or suspended.' });
      return;
    }
    db.prepare("UPDATE users SET status = ? WHERE id = ? AND role = 'customer'").run(status, req.params.id);
    res.json({ ok: true });
  });

  app.get('/api/admin/coupons', requireAuth, requireAdmin, (_req, res) => {
    const rows = db.prepare('SELECT * FROM coupons ORDER BY created_at DESC').all() as unknown as CouponRow[];
    res.json({
      coupons: rows.map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        description: c.description,
        discountType: c.discount_type,
        discountValue: c.discount_value,
        maxDiscount: c.max_discount,
        minAmount: c.min_amount,
        expiryDate: c.expiry_date,
        maxUsesPerUser: c.max_uses_per_user,
        isActive: Boolean(c.is_active),
      })),
    });
  });

  app.post('/api/admin/coupons', requireAuth, requireAdmin, (req, res) => {
    const body = req.body as {
      code?: string;
      title?: string;
      description?: string;
      discountType?: 'percent' | 'flat';
      discountValue?: number;
      maxDiscount?: number;
      minAmount?: number;
      expiryDate?: string;
      maxUsesPerUser?: number;
      isActive?: boolean;
    };

    if (!body.code?.trim() || !body.title?.trim() || !body.discountValue) {
      res.status(400).json({ error: 'Coupon code, title, and discount value are required.' });
      return;
    }
    const cleanCode = body.code.trim().toUpperCase();
    const exists = db.prepare('SELECT id FROM coupons WHERE UPPER(code) = ?').get(cleanCode);
    if (exists) {
      res.status(409).json({ error: 'A coupon with this code already exists.' });
      return;
    }

    const id = `cp_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO coupons (
        id, code, title, description, discount_type, discount_value,
        max_discount, min_amount, expiry_date, max_uses_per_user, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      cleanCode,
      body.title.trim(),
      (body.description || '').trim(),
      body.discountType === 'flat' ? 'flat' : 'percent',
      Number(body.discountValue),
      Number(body.maxDiscount || 0),
      Number(body.minAmount || 0),
      (body.expiryDate || '2027-12-31').trim(),
      Math.max(1, Number(body.maxUsesPerUser || 1)),
      body.isActive === false ? 0 : 1,
      new Date().toISOString()
    );

    res.status(201).json({ ok: true, id });
  });

  app.put('/api/admin/coupons/:id', requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM coupons WHERE id = ?').get(id) as unknown as CouponRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    const body = req.body as {
      code?: string;
      title?: string;
      description?: string;
      discountType?: 'percent' | 'flat';
      discountValue?: number;
      maxDiscount?: number;
      minAmount?: number;
      expiryDate?: string;
      maxUsesPerUser?: number;
      isActive?: boolean;
    };

    db.prepare(
      `UPDATE coupons SET
        code = ?, title = ?, description = ?, discount_type = ?, discount_value = ?,
        max_discount = ?, min_amount = ?, expiry_date = ?, max_uses_per_user = ?, is_active = ?
       WHERE id = ?`
    ).run(
      (body.code ?? existing.code).trim().toUpperCase(),
      (body.title ?? existing.title).trim(),
      (body.description ?? existing.description).trim(),
      body.discountType ?? existing.discount_type,
      Number(body.discountValue ?? existing.discount_value),
      Number(body.maxDiscount ?? existing.max_discount),
      Number(body.minAmount ?? existing.min_amount),
      (body.expiryDate ?? existing.expiry_date).trim(),
      Math.max(1, Number(body.maxUsesPerUser ?? existing.max_uses_per_user)),
      body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active,
      id
    );
    res.json({ ok: true });
  });

  app.delete('/api/admin/coupons/:id', requireAuth, requireAdmin, (req, res) => {
    db.prepare('DELETE FROM coupons WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // --- ADMIN SNACKS MANAGEMENT ROUTES ---
  app.get('/api/admin/snacks', requireAuth, requireAdmin, (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM snacks ORDER BY sort_order ASC, created_at DESC')
      .all() as unknown as SnackRow[];
    res.json({ snacks: rows.map(mapSnackRow) });
  });

  app.post('/api/admin/snacks', requireAuth, requireAdmin, (req, res) => {
    const body = req.body as {
      name?: string;
      category?: string;
      description?: string;
      price?: number;
      imageUrl?: string;
      isAvailable?: boolean;
    };

    if (!body.name?.trim() || !body.category || !SNACK_CATEGORIES.includes(body.category as (typeof SNACK_CATEGORIES)[number])) {
      res.status(400).json({ error: 'Valid snack name and category are required.' });
      return;
    }
    const price = Number(body.price);
    if (!Number.isFinite(price) || price <= 0) {
      res.status(400).json({ error: 'Price must be greater than ₹0.' });
      return;
    }
    if (!body.imageUrl?.trim() || !isSafePosterOrTrailerUrl(body.imageUrl, true)) {
      res.status(400).json({ error: 'Valid product image URL or uploaded image file (max 2MB) is required.' });
      return;
    }

    const id = `sn_${crypto.randomBytes(6).toString('hex')}`;
    const maxOrderRow = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM snacks').get() as { m: number };

    db.prepare(
      `INSERT INTO snacks (id, name, category, description, price, image_url, is_available, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      body.name.trim(),
      body.category,
      (body.description || '').trim(),
      Number(price.toFixed(2)),
      body.imageUrl.trim(),
      body.isAvailable === false ? 0 : 1,
      maxOrderRow.m + 1,
      new Date().toISOString()
    );

    const created = db.prepare('SELECT * FROM snacks WHERE id = ?').get(id) as unknown as SnackRow;
    res.status(201).json({ snack: mapSnackRow(created) });
  });

  app.put('/api/admin/snacks/:id', requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM snacks WHERE id = ?').get(id) as unknown as SnackRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Snack product not found.' });
      return;
    }

    const body = req.body as {
      name?: string;
      category?: string;
      description?: string;
      price?: number;
      imageUrl?: string;
      isAvailable?: boolean;
    };

    if (body.category !== undefined && !SNACK_CATEGORIES.includes(body.category as (typeof SNACK_CATEGORIES)[number])) {
      res.status(400).json({ error: 'Invalid snack category.' });
      return;
    }
    if (body.price !== undefined && (!Number.isFinite(Number(body.price)) || Number(body.price) <= 0)) {
      res.status(400).json({ error: 'Price must be greater than ₹0.' });
      return;
    }
    if (body.imageUrl !== undefined && (!body.imageUrl.trim() || !isSafePosterOrTrailerUrl(body.imageUrl, true))) {
      res.status(400).json({ error: 'Valid product image URL or uploaded image file (max 2MB) is required.' });
      return;
    }

    db.prepare(
      `UPDATE snacks
       SET name = ?, category = ?, description = ?, price = ?, image_url = ?, is_available = ?
       WHERE id = ?`
    ).run(
      (body.name ?? existing.name).trim(),
      body.category ?? existing.category,
      (body.description ?? existing.description).trim(),
      body.price !== undefined ? Number(Number(body.price).toFixed(2)) : existing.price,
      body.imageUrl !== undefined ? body.imageUrl.trim() : existing.image_url,
      body.isAvailable !== undefined ? (body.isAvailable ? 1 : 0) : existing.is_available,
      id
    );

    const updated = db.prepare('SELECT * FROM snacks WHERE id = ?').get(id) as unknown as SnackRow;
    res.json({ snack: mapSnackRow(updated) });
  });

  app.delete('/api/admin/snacks/:id', requireAuth, requireAdmin, (req, res) => {
    const info = db.prepare('DELETE FROM snacks WHERE id = ?').run(req.params.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Snack product not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- ADMIN POSTER MANAGEMENT & SYNC ROUTES ---
  app.get('/api/admin/posters/status', requireAuth, requireAdmin, (_req, res) => {
    const rows = db.prepare('SELECT poster_url, poster_source FROM movies').all() as Array<{
      poster_url: string;
      poster_source: string;
    }>;
    const missingCount = rows.filter((r) => !r.poster_url).length;
    res.json({
      ...getPosterProviderStatus(),
      totalMovies: rows.length,
      withPosterCount: rows.length - missingCount,
      missingCount,
    });
  });

  app.post('/api/admin/posters/sync', requireAuth, requireAdmin, async (req, res) => {
    const { force } = (req.body || {}) as { force?: boolean };
    try {
      const summary = await syncAllMoviePosters({ force: Boolean(force) });
      res.json(summary);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Poster synchronization failed.',
      });
    }
  });

  app.post('/api/admin/posters/:id/fetch', requireAuth, requireAdmin, async (req, res) => {
    const id = String(req.params.id || '');
    const { apply } = (req.body || {}) as { apply?: boolean };
    try {
      const result = await syncSingleMoviePoster(id, { apply: apply !== false });
      const updated = db.prepare('SELECT * FROM movies WHERE id = ?').get(id) as unknown as MovieRow;
      res.json({
        candidate: result.candidate,
        savedPosterUrl: result.savedPosterUrl,
        movie: mapMovieRow(updated),
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to fetch verified poster.',
      });
    }
  });

  app.put('/api/admin/posters/:id', requireAuth, requireAdmin, (req, res) => {
    const id = String(req.params.id || '');
    const { posterUrl } = req.body as { posterUrl?: string };
    const existing = db.prepare('SELECT id FROM movies WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'Movie not found.' });
      return;
    }
    if (!posterUrl?.trim() || !isSafePosterOrTrailerUrl(posterUrl, true)) {
      res.status(400).json({ error: 'Valid HTTPS URL or uploaded image file (max 2MB) is required.' });
      return;
    }

    let finalUrl = posterUrl.trim();
    if (finalUrl.startsWith('data:image/')) {
      finalUrl = saveUploadedPosterDataUri(id, finalUrl);
    }
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE movies SET poster_url = ?, poster_source = 'manual', poster_synced_at = ? WHERE id = ?`
    ).run(finalUrl, now, id);

    const updated = db.prepare('SELECT * FROM movies WHERE id = ?').get(id) as unknown as MovieRow;
    res.json({ movie: mapMovieRow(updated) });
  });

  // Vite Dev Middleware or Static Production Dist
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`MovieBook full-stack server running on http://0.0.0.0:${PORT}`);
    // Automatically sync any missing movie posters in the background on startup
    syncAllMoviePosters({ force: false })
      .then((res) => {
        if (res.updated > 0 || res.failed > 0) {
          console.log(
            `Poster auto-sync complete: ${res.updated} updated, ${res.skipped} already present, ${res.failed} failed`
          );
        }
      })
      .catch((err) => {
        console.error('Startup poster sync warning:', err);
      });
  });

  const shutdown = () => {
    server.close(() => {
      try {
        db.close();
      } catch {
        // ignore close error
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start MovieBook server:', err);
  process.exit(1);
});
