import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, db } from './db.ts';

export const POSTERS_DIR = path.join(DATA_DIR, 'posters');
if (!fs.existsSync(POSTERS_DIR)) {
  fs.mkdirSync(POSTERS_DIR, { recursive: true });
}

const LANG_TO_ISO: Record<string, string> = {
  Telugu: 'te',
  Hindi: 'hi',
  Tamil: 'ta',
  Malayalam: 'ml',
  Kannada: 'kn',
  English: 'en',
};

const LANG_TO_WIKI_HOST: Record<string, string> = {
  Telugu: 'te.wikipedia.org',
  Hindi: 'hi.wikipedia.org',
  Tamil: 'ta.wikipedia.org',
  Malayalam: 'ml.wikipedia.org',
  Kannada: 'kn.wikipedia.org',
  English: 'en.wikipedia.org',
};

const TRUSTED_IMAGE_HOSTS = new Set([
  'image.tmdb.org',
  'upload.wikimedia.org',
  'thumb.wikimedia.org',
]);

// Known transliteration aliases for regional cinema titles
const TITLE_ALIASES: Record<string, string[]> = {
  'akasham lo oka tara': ['Aakasamlo Oka Tara', 'Aakasam Lo Oka Tara', 'Akashamlo Oka Tara'],
  'pushpa 2: the rule': ['Pushpa 2: The Rule', 'Pushpa: The Rule - Part 2'],
  'kgf chapter 2': ['KGF: Chapter 2', 'K.G.F: Chapter 2'],
  '96': ["'96", '96 film'],
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeTitle(str: string): string {
  return str
    .toLowerCase()
    .replace(/['’":\-–—.,!?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function transliterateNormalize(str: string): string {
  return normalizeTitle(str)
    .replace(/aa/g, 'a')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/sh/g, 's')
    .replace(/\s+/g, '');
}

function isTmdbConfigured(): boolean {
  return Boolean(process.env.TMDB_READ_TOKEN?.trim() || process.env.TMDB_API_KEY?.trim());
}

export function getPosterProviderStatus() {
  return {
    tmdbConfigured: isTmdbConfigured(),
    fallbackProvider: 'Wikipedia & Wikimedia Film Index',
  };
}

async function fetchWithRateLimitRetry(
  url: string,
  options: RequestInit = {},
  maxAttempts = 3
): Promise<Response> {
  let attempt = 0;
  let lastResponse: Response | null = null;

  while (attempt < maxAttempts) {
    attempt += 1;
    const res = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(12000),
    });
    lastResponse = res;
    if (res.status === 429 || res.status === 503) {
      const retryAfterSec = Number(res.headers.get('retry-after') || '0');
      const waitMs = retryAfterSec > 0 ? Math.min(retryAfterSec * 1000, 6000) : 750 * attempt;
      await sleep(waitMs);
      continue;
    }
    return res;
  }

  return lastResponse!;
}

export interface PosterCandidate {
  posterUrl: string;
  source: 'tmdb' | 'wikipedia';
  matchedTitle: string;
  tmdbId?: string;
}

interface TmdbMovieResult {
  id: number;
  title: string;
  original_title?: string;
  original_language?: string;
  release_date?: string;
  poster_path?: string | null;
  popularity?: number;
}

async function searchTmdbForMovie(movie: {
  title: string;
  releaseYear: number;
  language: string;
}): Promise<PosterCandidate | null> {
  const readToken = process.env.TMDB_READ_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();
  if (!readToken && !apiKey) return null;

  const targetIso = LANG_TO_ISO[movie.language] || 'en';
  const titleNorm = normalizeTitle(movie.title);
  const titleTranslit = transliterateNormalize(movie.title);

  const aliases = [movie.title, ...(TITLE_ALIASES[movie.title.toLowerCase()] || [])];
  const candidates: Array<{ item: TmdbMovieResult; score: number }> = [];

  for (const queryTitle of aliases) {
    for (const useYear of [true, false]) {
      const url = new URL('https://api.themoviedb.org/3/search/movie');
      url.searchParams.set('query', queryTitle);
      url.searchParams.set('include_adult', 'false');
      if (useYear && movie.releaseYear > 1950) {
        url.searchParams.set('primary_release_year', String(movie.releaseYear));
      }
      if (!readToken && apiKey) {
        url.searchParams.set('api_key', apiKey);
      }

      const headers: Record<string, string> = {
        Accept: 'application/json',
        'User-Agent': 'MovieBook/1.0 (bookings@moviebook.cinema)',
      };
      if (readToken) {
        headers.Authorization = `Bearer ${readToken}`;
      }

      const res = await fetchWithRateLimitRetry(url.toString(), { headers });
      if (!res.ok) continue;

      const data = (await res.json()) as { results?: TmdbMovieResult[] };
      for (const item of data.results || []) {
        if (!item.poster_path) continue;
        let score = 0;
        const itemTitle = normalizeTitle(item.title || '');
        const itemOrig = normalizeTitle(item.original_title || '');
        const itemTranslit = transliterateNormalize(item.title || '');

        if (itemTitle === titleNorm || itemOrig === titleNorm) score += 60;
        else if (itemTranslit === titleTranslit) score += 50;
        else if (itemTitle.includes(titleNorm) || titleNorm.includes(itemTitle)) score += 30;
        else continue;

        const itemYear = Number((item.release_date || '').slice(0, 4));
        if (itemYear === movie.releaseYear) score += 35;
        else if (itemYear && Math.abs(itemYear - movie.releaseYear) <= 1) score += 20;
        else if (itemYear && Math.abs(itemYear - movie.releaseYear) > 3) score -= 25;

        if (item.original_language === targetIso) score += 25;
        score += Math.min(10, Math.round((item.popularity || 0) / 20));

        candidates.push({ item, score });
      }
      if (candidates.some((c) => c.score >= 90)) break;
    }
    if (candidates.some((c) => c.score >= 90)) break;
  }

  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  if (!best || best.score < 40 || !best.item.poster_path) {
    return null;
  }

  const posterPath = best.item.poster_path.startsWith('/')
    ? best.item.poster_path
    : `/${best.item.poster_path}`;

  return {
    posterUrl: `https://image.tmdb.org/t/p/w500${posterPath}`,
    source: 'tmdb',
    matchedTitle: `${best.item.title} (${(best.item.release_date || '').slice(0, 4) || movie.releaseYear})`,
    tmdbId: String(best.item.id),
  };
}

interface WikiPage {
  pageid?: number;
  missing?: unknown;
  index?: number;
  title: string;
  extract?: string;
  thumbnail?: { source: string; width?: number; height?: number };
  original?: { source: string; width?: number; height?: number };
}

function scoreWikiPage(
  page: WikiPage,
  movie: { title: string; releaseYear: number; language: string; director?: string }
): number {
  const pageTitle = page.title || '';
  const pageTitleLower = pageTitle.toLowerCase();
  const extractLower = (page.extract || '').toLowerCase();

  // Reject soundtrack albums, filmographies, list articles, actor biographies
  if (
    pageTitleLower.includes('soundtrack') ||
    pageTitleLower.includes('discography') ||
    pageTitleLower.includes('filmography') ||
    pageTitleLower.startsWith('list of ')
  ) {
    return -100;
  }

  const image = page.thumbnail?.source || page.original?.source;
  if (!image) return -100;
  const imgLower = image.toLowerCase();
  if (imgLower.endsWith('.svg') || imgLower.includes('logo') || imgLower.includes('cropped')) {
    return -50;
  }

  const cleanPageTitle = pageTitle.replace(/\s*\([^)]*\)\s*/g, '').trim();
  const normMovie = normalizeTitle(movie.title);
  const normPage = normalizeTitle(cleanPageTitle);
  const translitMovie = transliterateNormalize(movie.title);
  const translitPage = transliterateNormalize(cleanPageTitle);

  const aliases = [movie.title, ...(TITLE_ALIASES[movie.title.toLowerCase()] || [])];
  const aliasMatch = aliases.some(
    (a) =>
      normalizeTitle(a) === normPage ||
      transliterateNormalize(a) === translitPage
  );

  let score = 0;
  if (normPage === normMovie || aliasMatch) {
    score += 65;
  } else if (translitPage === translitMovie) {
    score += 55;
  } else {
    const basePart = normalizeTitle(movie.title.split(':')[0]);
    if (basePart && normPage.includes(basePart)) {
      score += 25;
    } else {
      return -100;
    }
  }

  const combinedText = `${pageTitleLower} ${extractLower}`;
  if (
    combinedText.includes('film') ||
    combinedText.includes('directed by') ||
    combinedText.includes('cinema') ||
    combinedText.includes('movie')
  ) {
    score += 25;
  } else {
    // Do not return actor/person biographies
    return -100;
  }

  if (combinedText.includes(String(movie.releaseYear))) {
    score += 25;
  } else if (
    combinedText.includes(String(movie.releaseYear - 1)) ||
    combinedText.includes(String(movie.releaseYear + 1))
  ) {
    score += 12;
  }

  if (combinedText.includes(movie.language.toLowerCase())) {
    score += 15;
  }
  if (movie.director && extractLower.includes(movie.director.toLowerCase().split(' ')[0])) {
    score += 15;
  }

  // Prefer Wikipedia /en/ fair-use theatrical posters over Commons candid photos
  if (imgLower.includes('/wikipedia/en/')) {
    score += 15;
  }

  return score;
}

async function searchWikipediaForMovie(movie: {
  title: string;
  releaseYear: number;
  language: string;
  director?: string;
}): Promise<PosterCandidate | null> {
  const aliases = Array.from(
    new Set([movie.title, ...(TITLE_ALIASES[movie.title.toLowerCase()] || [])])
  );

  const exactCandidates: string[] = [];
  for (const t of aliases) {
    exactCandidates.push(
      `${t} (${movie.releaseYear} film)`,
      `${t} (${movie.releaseYear} ${movie.language} film)`,
      `${t} (${movie.language} film)`,
      `${t} (film)`,
      t.replace(':', ' –'),
      t
    );
  }

  let best: { score: number; page: WikiPage; imageUrl: string } | null = null;
  const headers = { 'User-Agent': 'MovieBook/1.0 (bookings@moviebook.cinema)' };

  // Batch check exact Wikipedia titles (4 at a time via pipe separator)
  for (let i = 0; i < exactCandidates.length; i += 4) {
    const batch = exactCandidates.slice(i, i + 4);
    const url =
      `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(batch.join('|'))}` +
      `&redirects=1&prop=pageimages|extracts&exintro=1&explaintext=1&exsentences=3&piprop=thumbnail|original&pilicense=any&pithumbsize=500&format=json`;
    const res = await fetchWithRateLimitRetry(url, { headers });
    if (!res.ok) continue;

    const json = (await res.json()) as { query?: { pages?: Record<string, WikiPage> } };
    for (const page of Object.values(json.query?.pages || {})) {
      if (page.missing !== undefined) continue;
      const score = scoreWikiPage(page, movie);
      const imageUrl = (page.thumbnail?.source || page.original?.source || '').split('?')[0];
      if (score > 0 && imageUrl && (!best || score > best.score)) {
        best = { score, page, imageUrl };
      }
    }
    if (best && best.score >= 110) break;
  }

  // Fallback search across English & regional Wikipedia if not confidently matched
  if (!best || best.score < 70) {
    const wikiHosts = Array.from(
      new Set(['en.wikipedia.org', LANG_TO_WIKI_HOST[movie.language] || 'en.wikipedia.org'])
    );
    const searchTerms = [
      ...aliases.map((t) => `${t} ${movie.releaseYear} ${movie.language} film`),
      ...aliases.map((t) => `${t} ${movie.director || ''} film`.trim()),
      ...aliases.map((t) => `${t} ${movie.releaseYear} film`),
    ];

    for (const host of wikiHosts) {
      for (const term of searchTerms) {
        const url =
          `https://${host}/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(term)}` +
          `&gsrlimit=5&prop=pageimages|extracts&exintro=1&explaintext=1&exsentences=3&piprop=thumbnail|original&pilicense=any&pithumbsize=500&format=json`;
        const res = await fetchWithRateLimitRetry(url, { headers });
        if (!res.ok) continue;
        const json = (await res.json()) as { query?: { pages?: Record<string, WikiPage> } };
        const pages = Object.values(json.query?.pages || {}).sort(
          (a, b) => (a.index ?? 99) - (b.index ?? 99)
        );
        for (const page of pages) {
          const score = scoreWikiPage(page, movie);
          const imageUrl = (page.thumbnail?.source || page.original?.source || '').split('?')[0];
          if (score > 0 && imageUrl && (!best || score > best.score)) {
            best = { score, page, imageUrl };
          }
        }
        if (best && best.score >= 95) break;
      }
      if (best && best.score >= 95) break;
    }
  }

  if (!best) return null;

  return {
    posterUrl: best.imageUrl,
    source: 'wikipedia',
    matchedTitle: best.page.title,
  };
}

export async function findMoviePosterCandidate(movie: {
  title: string;
  releaseYear: number;
  language: string;
  director?: string;
}): Promise<PosterCandidate | null> {
  const tmdbMatch = await searchTmdbForMovie(movie);
  if (tmdbMatch) return tmdbMatch;

  return searchWikipediaForMovie(movie);
}

function isTrustedExternalImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && TRUSTED_IMAGE_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

export async function downloadAndCachePoster(
  movieId: string,
  externalUrl: string
): Promise<string> {
  if (!isTrustedExternalImageUrl(externalUrl)) {
    throw new Error('Untrusted external poster host.');
  }

  const res = await fetchWithRateLimitRetry(externalUrl, {
    headers: {
      'User-Agent': 'MovieBook/1.0 (bookings@moviebook.cinema)',
      Accept: 'image/*',
    },
  });

  if (!res.ok) {
    throw new Error(`Image server returned HTTP ${res.status}`);
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.startsWith('image/')) {
    throw new Error(`Expected image response but received ${contentType || 'unknown'}`);
  }

  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length < 1500) {
    throw new Error('Downloaded image payload is empty or invalid.');
  }

  const ext = contentType.includes('png')
    ? 'png'
    : contentType.includes('webp')
      ? 'webp'
      : 'jpg';
  const safeId = movieId.replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `${safeId}.${ext}`;
  const targetPath = path.resolve(POSTERS_DIR, filename);
  if (!targetPath.startsWith(POSTERS_DIR + path.sep)) {
    throw new Error('Invalid poster file destination.');
  }

  // Remove any stale extensions for the same movie ID
  for (const oldExt of ['jpg', 'jpeg', 'png', 'webp']) {
    const oldFile = path.resolve(POSTERS_DIR, `${safeId}.${oldExt}`);
    if (oldFile !== targetPath && fs.existsSync(oldFile)) {
      fs.unlinkSync(oldFile);
    }
  }

  fs.writeFileSync(targetPath, buffer);
  return `/api/posters/${filename}`;
}

export function saveUploadedPosterDataUri(movieId: string, dataUri: string): string {
  const match = dataUri.match(/^data:image\/(png|jpeg|jpg|webp);base64,([a-zA-Z0-9+/=]+)$/);
  if (!match) {
    throw new Error('Invalid base64 image file.');
  }
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length < 500 || buffer.length > 2_500_000) {
    throw new Error('Uploaded image must be between 500 bytes and 2.5 MB.');
  }
  const safeId = movieId.replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `${safeId}.${ext}`;
  const targetPath = path.resolve(POSTERS_DIR, filename);
  if (!targetPath.startsWith(POSTERS_DIR + path.sep)) {
    throw new Error('Invalid poster path.');
  }

  for (const oldExt of ['jpg', 'jpeg', 'png', 'webp']) {
    const oldFile = path.resolve(POSTERS_DIR, `${safeId}.${oldExt}`);
    if (oldFile !== targetPath && fs.existsSync(oldFile)) {
      fs.unlinkSync(oldFile);
    }
  }

  fs.writeFileSync(targetPath, buffer);
  return `/api/posters/${filename}`;
}

export interface MoviePosterSyncRecord {
  movieId: string;
  title: string;
  status: 'updated' | 'skipped' | 'failed';
  posterUrl?: string;
  source?: string;
  matchedTitle?: string;
  error?: string;
}

function isPosterFileHealthy(posterUrl: string): boolean {
  if (!posterUrl) return false;
  if (posterUrl.startsWith('/api/posters/')) {
    const file = path.basename(posterUrl);
    const resolved = path.resolve(POSTERS_DIR, file);
    return resolved.startsWith(POSTERS_DIR + path.sep) && fs.existsSync(resolved);
  }
  if (posterUrl.startsWith('/src/assets/')) {
    const resolved = path.resolve(process.cwd(), posterUrl.slice(1));
    return fs.existsSync(resolved);
  }
  return posterUrl.startsWith('https://');
}

export async function syncSingleMoviePoster(
  movieId: string,
  options: { apply?: boolean } = { apply: true }
): Promise<{
  candidate: PosterCandidate;
  savedPosterUrl: string;
}> {
  const row = db
    .prepare('SELECT id, title, language, release_year, director, poster_url FROM movies WHERE id = ?')
    .get(movieId) as
    | {
        id: string;
        title: string;
        language: string;
        release_year: number;
        director: string;
        poster_url: string;
      }
    | undefined;

  if (!row) {
    throw new Error('Movie not found.');
  }

  const candidate = await findMoviePosterCandidate({
    title: row.title,
    releaseYear: row.release_year,
    language: row.language,
    director: row.director,
  });

  if (!candidate) {
    throw new Error(`No verified poster match found for "${row.title}" (${row.release_year}).`);
  }

  if (options.apply === false) {
    return {
      candidate,
      savedPosterUrl: candidate.posterUrl,
    };
  }

  let finalPosterUrl = candidate.posterUrl;
  if (candidate.source === 'tmdb') {
    // Verify TMDB w500 URL resolves with valid image status, and keep exact TMDB w500 URL
    const check = await fetchWithRateLimitRetry(candidate.posterUrl, { method: 'HEAD' });
    if (!check.ok) {
      finalPosterUrl = await downloadAndCachePoster(row.id, candidate.posterUrl);
    }
  } else {
    // Cache Wikipedia/Wikimedia poster locally to eliminate browser 429 rate-limit failures
    finalPosterUrl = await downloadAndCachePoster(row.id, candidate.posterUrl);
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE movies
     SET poster_url = ?, tmdb_id = ?, poster_source = ?, poster_synced_at = ?
     WHERE id = ?`
  ).run(finalPosterUrl, candidate.tmdbId || '', candidate.source, now, row.id);

  return {
    candidate,
    savedPosterUrl: finalPosterUrl,
  };
}

let activeSyncPromise: Promise<{
  total: number;
  updated: number;
  skipped: number;
  failed: number;
  results: MoviePosterSyncRecord[];
}> | null = null;

export async function syncAllMoviePosters(options: { force?: boolean } = {}) {
  if (activeSyncPromise && !options.force) {
    return activeSyncPromise;
  }

  const runner = async () => {
    const movies = db
      .prepare(
        'SELECT id, title, language, release_year, director, poster_url FROM movies ORDER BY featured_order ASC'
      )
      .all() as Array<{
      id: string;
      title: string;
      language: string;
      release_year: number;
      director: string;
      poster_url: string;
    }>;

    const results: MoviePosterSyncRecord[] = [];
    const seenSourceUrls = new Set<string>();
    let updated = 0;
    let skipped = 0;
    let failed = 0;

    for (const m of movies) {
      const healthy = isPosterFileHealthy(m.poster_url);
      if (!options.force && healthy) {
        skipped += 1;
        results.push({
          movieId: m.id,
          title: m.title,
          status: 'skipped',
          posterUrl: m.poster_url,
        });
        continue;
      }

      try {
        const candidate = await findMoviePosterCandidate({
          title: m.title,
          releaseYear: m.release_year,
          language: m.language,
          director: m.director,
        });

        if (!candidate) {
          failed += 1;
          results.push({
            movieId: m.id,
            title: m.title,
            status: 'failed',
            error: 'No verified poster match returned by API.',
          });
          continue;
        }

        // Prevent reusing the exact same external poster URL for two different movies
        if (seenSourceUrls.has(candidate.posterUrl)) {
          failed += 1;
          results.push({
            movieId: m.id,
            title: m.title,
            status: 'failed',
            error: 'Duplicate poster candidate rejected to preserve unique movie posters.',
          });
          continue;
        }
        seenSourceUrls.add(candidate.posterUrl);

        let finalPosterUrl = candidate.posterUrl;
        if (candidate.source === 'tmdb') {
          const headRes = await fetchWithRateLimitRetry(candidate.posterUrl, { method: 'HEAD' });
          if (!headRes.ok) {
            finalPosterUrl = await downloadAndCachePoster(m.id, candidate.posterUrl);
          }
        } else {
          finalPosterUrl = await downloadAndCachePoster(m.id, candidate.posterUrl);
        }

        const now = new Date().toISOString();
        db.prepare(
          `UPDATE movies
           SET poster_url = ?, tmdb_id = ?, poster_source = ?, poster_synced_at = ?
           WHERE id = ?`
        ).run(finalPosterUrl, candidate.tmdbId || '', candidate.source, now, m.id);

        updated += 1;
        results.push({
          movieId: m.id,
          title: m.title,
          status: 'updated',
          posterUrl: finalPosterUrl,
          source: candidate.source,
          matchedTitle: candidate.matchedTitle,
        });

        // Respect upstream rate limits between requests
        await sleep(180);
      } catch (err) {
        failed += 1;
        results.push({
          movieId: m.id,
          title: m.title,
          status: 'failed',
          error: err instanceof Error ? err.message : 'Poster sync failed.',
        });
      }
    }

    return {
      total: movies.length,
      updated,
      skipped,
      failed,
      results,
    };
  };

  activeSyncPromise = runner().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}
