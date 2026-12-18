import React, { useState } from 'react';
import { LogOut, Menu, Search, ShieldCheck, ShoppingBag, User, X } from 'lucide-react';
import { ActivePage, AuthUser } from '../types/cinema';

interface NavbarProps {
  activePage: ActivePage;
  currentUser: AuthUser | null;
  onNavigate: (page: ActivePage) => void;
  onSearchClick: () => void;
  onProfileClick: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  bookingCount: number;
  snackCartCount?: number;
  onOpenSnackCart?: () => void;
}

const FilmReelLogo: React.FC = () => (
  <svg
    viewBox="0 0 40 40"
    className="h-9 w-9 shrink-0 text-[#DFB16B]"
    fill="none"
    aria-hidden="true"
  >
    <circle cx="20" cy="20" r="17" stroke="currentColor" strokeWidth="2.2" fill="#3B2116" />
    <circle cx="20" cy="20" r="13.5" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" opacity="0.55" />
    <circle cx="20" cy="20" r="3.6" fill="currentColor" />
    <circle cx="20" cy="10" r="3.1" fill="#F5EBD9" />
    <circle cx="20" cy="30" r="3.1" fill="#F5EBD9" />
    <circle cx="10" cy="20" r="3.1" fill="#F5EBD9" />
    <circle cx="30" cy="20" r="3.1" fill="#F5EBD9" />
    <circle cx="12.9" cy="12.9" r="2.3" fill="#C88A3B" />
    <circle cx="27.1" cy="27.1" r="2.3" fill="#C88A3B" />
    <circle cx="27.1" cy="12.9" r="2.3" fill="#C88A3B" />
    <circle cx="12.9" cy="27.1" r="2.3" fill="#C88A3B" />
  </svg>
);

export const Navbar: React.FC<NavbarProps> = ({
  activePage,
  currentUser,
  onNavigate,
  onSearchClick,
  onProfileClick,
  onOpenAuth,
  onLogout,
  bookingCount,
  snackCartCount = 0,
  onOpenSnackCart,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { id: ActivePage; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'movies', label: 'Movies' },
    { id: 'snacks', label: 'Snacks' },
    { id: 'offers', label: 'Offers' },
    { id: 'about', label: 'About' },
    { id: 'contact', label: 'Contact' },
  ];

  const handleNav = (id: ActivePage) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#5C3622]/70 bg-[#26140C] text-[#F5EBD9] shadow-md">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
        {/* Brand Lockup: MovieBook logo with film reel icon + Tagline */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="group flex items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#DFB16B]"
        >
          <FilmReelLogo />
          <div className="flex flex-col leading-tight">
            <span className="font-serif-display text-xl font-bold tracking-tight text-[#FAF4E8] transition-colors group-hover:text-[#DFB16B] sm:text-2xl whitespace-nowrap">
              MovieBook
            </span>
            <span className="text-[11px] font-medium tracking-wider text-[#D9B98A] whitespace-nowrap">
              Book &bull; Watch &bull; Enjoy.
            </span>
          </div>
        </button>

        {/* Center Navigation Links */}
        <nav aria-label="Primary Navigation" className="hidden items-center gap-7 md:flex">
          {navItems.map((item) => {
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative py-1.5 text-sm font-medium tracking-wide transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#DFB16B] ${
                  isActive ? 'text-[#DFB16B]' : 'text-[#F5EBD9]/90 hover:text-[#DFB16B]'
                }`}
              >
                {item.label}
                <span
                  className={`absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-[#DFB16B] transition-transform duration-200 ${
                    isActive ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </button>
            );
          })}
          {currentUser?.role === 'admin' && (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className={`relative flex items-center gap-1.5 py-1.5 text-sm font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 ${
                activePage === 'admin' ? 'text-[#DFB16B]' : 'text-[#DFB16B]/90 hover:text-[#FAF4E8]'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Admin</span>
            </button>
          )}
        </nav>

        {/* Right Icons: Search, Profile / Auth, Logout */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onSearchClick}
            aria-label="Search movies"
            title="Search movies"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#5B3723] bg-[#361D12] text-[#F5EBD9] transition-colors hover:border-[#DFB16B] hover:bg-[#492718] hover:text-[#DFB16B] focus-visible:outline-2 focus-visible:outline-[#DFB16B]"
          >
            <Search className="h-[18px] w-[18px]" />
          </button>

          {onOpenSnackCart && (
            <button
              type="button"
              onClick={onOpenSnackCart}
              aria-label="Open snacks cart"
              title="Snacks & Beverages Cart"
              className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[#5B3723] bg-[#361D12] text-[#F5EBD9] transition-colors hover:border-[#DFB16B] hover:bg-[#492718] hover:text-[#DFB16B] focus-visible:outline-2 focus-visible:outline-[#DFB16B]"
            >
              <ShoppingBag className="h-[18px] w-[18px]" />
              {snackCartCount > 0 && (
                <span className="font-mono-ticket absolute -top-1 -right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#C88A3B] px-1 text-[10px] font-bold text-[#24120B] tabular-nums">
                  {snackCartCount}
                </span>
              )}
            </button>
          )}

          {currentUser ? (
            <>
              <button
                type="button"
                onClick={currentUser.role === 'admin' ? () => handleNav('admin') : onProfileClick}
                aria-label={currentUser.role === 'admin' ? 'Admin Dashboard' : 'Customer Profile and Bookings'}
                title={currentUser.role === 'admin' ? 'Admin Dashboard' : 'My Profile & Bookings'}
                className="relative flex h-10 items-center gap-2 rounded-full border border-[#5B3723] bg-[#361D12] px-3.5 text-xs font-semibold text-[#F5EBD9] transition-colors hover:border-[#DFB16B] hover:bg-[#492718] hover:text-[#DFB16B]"
              >
                {currentUser.role === 'admin' ? (
                  <ShieldCheck className="h-4 w-4 text-[#DFB16B]" />
                ) : (
                  <User className="h-4 w-4 text-[#DFB16B]" />
                )}
                <span className="hidden max-w-[100px] truncate sm:inline">{currentUser.name.split(' ')[0]}</span>
                {currentUser.role === 'customer' && bookingCount > 0 && (
                  <span className="flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#C88A3B] px-1 text-[10px] font-bold text-[#24120B] tabular-nums">
                    {bookingCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onLogout}
                aria-label="Sign out"
                title="Logout"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#5B3723] bg-[#361D12] text-[#F5EBD9] transition-colors hover:border-[#DFB16B] hover:bg-[#492718] hover:text-[#DFB16B]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onOpenAuth}
                className="hidden rounded-full bg-[#C88A3B] px-4 py-2 text-xs font-bold tracking-wide text-[#24120B] transition-colors hover:bg-[#DFB16B] sm:inline-flex whitespace-nowrap"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={onOpenAuth}
                aria-label="Account sign in"
                title="Sign In / Register"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#5B3723] bg-[#361D12] text-[#F5EBD9] transition-colors hover:border-[#DFB16B] hover:bg-[#492718] hover:text-[#DFB16B]"
              >
                <User className="h-[18px] w-[18px]" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#5B3723] bg-[#361D12] text-[#F5EBD9] md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-[#5C3622]/70 bg-[#2E1910] px-5 py-4 md:hidden">
          <div className="flex flex-col gap-2">
            {navItems.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`flex items-center justify-between rounded-lg px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#C88A3B] text-[#24120B]'
                      : 'text-[#F5EBD9] hover:bg-[#3F2316]'
                  }`}
                >
                  <span>{item.label}</span>
                </button>
              );
            })}
            {currentUser?.role === 'admin' && (
              <button
                type="button"
                onClick={() => handleNav('admin')}
                className="flex items-center gap-2 rounded-lg bg-[#3F2316] px-3.5 py-2.5 text-left text-sm font-semibold text-[#DFB16B]"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Admin Dashboard</span>
              </button>
            )}
            {!currentUser && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth();
                }}
                className="mt-1 rounded-lg bg-[#C88A3B] px-3.5 py-2.5 text-center text-sm font-bold text-[#24120B]"
              >
                Sign In / Register
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
