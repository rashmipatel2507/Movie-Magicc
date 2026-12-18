import React, { useCallback, useEffect, useState } from 'react';
import { Film, Loader2, RefreshCw } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Movie } from '../types/cinema';

interface MoviePosterProps {
  movie: Movie;
  className?: string;
}

export const MoviePoster: React.FC<MoviePosterProps> = ({ movie, className = '' }) => {
  const [resolvedUrl, setResolvedUrl] = useState<string>(movie.posterUrl || '');
  const [retrying, setRetrying] = useState(false);
  const [hasTriedAutoRetry, setHasTriedAutoRetry] = useState(false);
  const [failed, setFailed] = useState(false);

  // Keep in sync if parent movie catalog refreshes (e.g., after Admin poster update)
  useEffect(() => {
    setResolvedUrl(movie.posterUrl || '');
    setFailed(false);
    setHasTriedAutoRetry(false);
  }, [movie.id, movie.posterUrl]);

  const triggerPosterRetry = useCallback(async () => {
    if (retrying) return;
    setRetrying(true);
    setFailed(false);
    setHasTriedAutoRetry(true);
    try {
      const res = await apiFetch<{ posterUrl: string }>(`/api/movies/${movie.id}/retry-poster`, {
        method: 'POST',
      });
      if (res.posterUrl) {
        setResolvedUrl(res.posterUrl);
        setFailed(false);
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setRetrying(false);
    }
  }, [movie.id, retrying]);

  // Automatically fetch a missing poster from the backend if DB entry is empty
  useEffect(() => {
    if (!resolvedUrl && !hasTriedAutoRetry && !retrying) {
      void triggerPosterRetry();
    }
  }, [resolvedUrl, hasTriedAutoRetry, retrying, triggerPosterRetry]);

  const upcomingBadge =
    movie.status !== 'now_showing' ? (
      <div className="pointer-events-none absolute top-2.5 right-2.5 z-10 flex items-center gap-1 rounded-md bg-[#24120B]/90 px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#DFB16B] uppercase shadow">
        <Film className="h-3 w-3" />
        <span>{movie.status === 'upcoming_uncertain' ? 'Upcoming TBA' : 'Coming Soon'}</span>
      </div>
    ) : null;

  if (resolvedUrl && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#2B170F] ${className}`}>
        <img
          src={resolvedUrl}
          alt={`${movie.title} (${movie.releaseYear}) theatrical poster`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => {
            if (!hasTriedAutoRetry) {
              void triggerPosterRetry();
            } else {
              setFailed(true);
            }
          }}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#24120B]/70 via-transparent to-transparent" />
        {upcomingBadge}
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-[#24120B] p-4 text-center text-[#FAF4E8] ${className}`}
    >
      {upcomingBadge}
      {retrying ? (
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-[#DFB16B]" />
          <span className="text-[11px] font-medium text-[#EAD8BE]">Fetching poster…</span>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2.5">
          <p className="font-serif-display line-clamp-2 text-sm font-bold text-[#FAF4E8]">
            {movie.title}
          </p>
          <p className="text-[11px] text-[#D8C2A2]">
            {movie.language} &middot; {movie.releaseYear}
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void triggerPosterRetry();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#C88A3B]/60 bg-[#3A2014] px-3 py-1 text-[11px] font-semibold text-[#DFB16B] transition-colors hover:bg-[#C88A3B] hover:text-[#24120B]"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry Poster</span>
          </button>
        </div>
      )}
    </div>
  );
};
