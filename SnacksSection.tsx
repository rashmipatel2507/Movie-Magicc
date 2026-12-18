import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Coffee,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Ticket,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { SnackCategory, SnackItem } from '../types/cinema';

export interface SnackPhotoProps {
  imageUrl: string;
  name: string;
  category: string;
  className?: string;
}

const CATEGORY_FALLBACK_PHOTO: Record<string, string> = {
  Popcorn: '/src/assets/images/snacks/classic-popcorn.jpg',
  Beverages: '/src/assets/images/snacks/coca-cola.jpg',
  'Quick Bites': '/src/assets/images/snacks/french-fries.jpg',
  Combos: '/src/assets/images/snacks/couple-combo.jpg',
};

export const SnackPhoto: React.FC<SnackPhotoProps> = ({
  imageUrl,
  name,
  category,
  className = '',
}) => {
  const [failedPrimary, setFailedPrimary] = useState(false);
  const [failedFallback, setFailedFallback] = useState(false);

  useEffect(() => {
    setFailedPrimary(false);
    setFailedFallback(false);
  }, [imageUrl]);

  const fallbackUrl =
    CATEGORY_FALLBACK_PHOTO[category] || '/src/assets/images/snacks/classic-popcorn.jpg';
  const activeSrc = !failedPrimary && imageUrl ? imageUrl : fallbackUrl;

  if (failedFallback) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#3A2014] to-[#6B4028] p-3 text-center text-[#FAF4E8] ${className}`}
      >
        <span className="font-serif-display text-sm font-bold">{name}</span>
        <span className="mt-1 text-[10px] tracking-wider text-[#DFB16B] uppercase">{category}</span>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={name}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => {
        if (!failedPrimary && activeSrc !== fallbackUrl) {
          setFailedPrimary(true);
        } else {
          setFailedFallback(true);
        }
      }}
      className={`h-full w-full object-cover object-center ${className}`}
    />
  );
};

interface SnacksSectionProps {
  snacks: SnackItem[];
  snackCart: Record<string, number>;
  onAddSnack: (snackId: string, quantity: number) => void;
  onUpdateCartQty: (snackId: string, quantity: number) => void;
  onRemoveSnack: (snackId: string) => void;
  onClearCart: () => void;
  onProceedToBooking?: () => void;
  compact?: boolean;
  cartDrawerOpen: boolean;
  onSetCartDrawerOpen: (open: boolean) => void;
}

const SNACK_TABS: Array<{ id: 'All' | SnackCategory; label: string }> = [
  { id: 'All', label: 'All Treats' },
  { id: 'Popcorn', label: 'Popcorn' },
  { id: 'Beverages', label: 'Beverages' },
  { id: 'Quick Bites', label: 'Quick Bites' },
  { id: 'Combos', label: 'Combos' },
];

export const SnacksSection: React.FC<SnacksSectionProps> = ({
  snacks,
  snackCart,
  onAddSnack,
  onUpdateCartQty,
  onRemoveSnack,
  onClearCart,
  onProceedToBooking,
  compact = false,
  cartDrawerOpen,
  onSetCartDrawerOpen,
}) => {
  const [activeTab, setActiveTab] = useState<'All' | SnackCategory>('All');
  const [cardQuantities, setCardQuantities] = useState<Record<string, number>>({});
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const filteredSnacks = useMemo(() => {
    if (activeTab === 'All') return snacks;
    return snacks.filter((s) => s.category === activeTab);
  }, [snacks, activeTab]);

  const cartEntries = useMemo(() => {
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
      .filter((entry): entry is { snack: SnackItem; quantity: number; subtotal: number } => entry !== null);
  }, [snackCart, snacks]);

  const totalItems = useMemo(
    () => cartEntries.reduce((acc, item) => acc + item.quantity, 0),
    [cartEntries]
  );

  const cartSubtotal = useMemo(
    () => Number(cartEntries.reduce((acc, item) => acc + item.subtotal, 0).toFixed(2)),
    [cartEntries]
  );

  const getDraftQty = (id: string) => cardQuantities[id] ?? 1;

  const setDraftQty = (id: string, next: number) => {
    const clamped = Math.max(1, Math.min(10, next));
    setCardQuantities((prev) => ({ ...prev, [id]: clamped }));
  };

  const handleAddClick = (snack: SnackItem) => {
    const qty = getDraftQty(snack.id);
    onAddSnack(snack.id, qty);
    setJustAddedId(snack.id);
    setTimeout(() => {
      setJustAddedId((curr) => (curr === snack.id ? null : curr));
    }, 1500);
  };

  return (
    <section
      id="snacks-beverages"
      aria-labelledby="snacks-heading"
      className={compact ? 'py-2' : 'mx-auto max-w-[1280px] px-4 pt-8 pb-16 sm:px-8'}
    >
      {/* Header Row */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#D7C1A0] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold tracking-widest text-[#8C521E] uppercase">
            <UtensilsCrossed className="h-3.5 w-3.5" />
            <span>Cinema Café &amp; Gourmet Counter</span>
          </div>
          <h2
            id="snacks-heading"
            className="font-serif-display mt-1 text-2xl font-bold tracking-tight text-[#2C1810] sm:text-3xl"
          >
            Snacks &amp; Beverages
          </h2>
          <p className="mt-1 text-xs text-[#6B4A35] sm:text-sm">
            Pre-order freshly popped tubs, chilled fountain drinks, quick bites, and theatre combos delivered to your screening.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSetCartDrawerOpen(true)}
          className="inline-flex items-center gap-2.5 rounded-full bg-[#3A2014] px-5 py-2.5 text-xs font-bold text-[#FAF4E8] shadow-md transition-colors hover:bg-[#522D1C] sm:text-sm"
        >
          <ShoppingBag className="h-4 w-4 text-[#DFB16B]" />
          <span>Snack Cart</span>
          <span className="font-mono-ticket rounded-full bg-[#C88A3B] px-2 py-0.5 text-[11px] font-bold text-[#24120B] tabular-nums">
            {totalItems} {totalItems > 0 ? `· ₹${cartSubtotal}` : ''}
          </span>
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div
        role="tablist"
        aria-label="Snack Categories"
        className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-[#DFC9A8] bg-[#EFE2CA] p-1.5"
      >
        {SNACK_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition-all sm:text-sm ${
                isActive
                  ? 'bg-[#3A2014] text-[#DFB16B] shadow-sm'
                  : 'text-[#4A2E20] hover:bg-[#E4D1B0]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Product Grid */}
      {filteredSnacks.length === 0 ? (
        <div className="rounded-2xl border border-[#DFC9A8] bg-[#FAF4E8] p-10 text-center">
          <Coffee className="mx-auto h-10 w-10 text-[#9C6226]" />
          <p className="font-serif-display mt-3 text-lg font-bold text-[#2C1810]">
            No items available in this category right now
          </p>
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 gap-5 sm:grid-cols-2 ${
            compact ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
          }`}
        >
          {filteredSnacks.map((snack) => {
            const draftQty = getDraftQty(snack.id);
            const inCartQty = snackCart[snack.id] ?? 0;
            const added = justAddedId === snack.id;

            return (
              <article
                key={snack.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[#DEC9A8] bg-[#FAF4E8] shadow-[0_6px_18px_rgba(44,24,16,0.07)] transition-all duration-300 hover:-translate-y-1 hover:border-[#C88A3B] hover:shadow-[0_14px_28px_rgba(44,24,16,0.14)]"
              >
                {/* Product Photograph */}
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#2E1810]">
                  <SnackPhoto
                    imageUrl={snack.imageUrl}
                    name={snack.name}
                    category={snack.category}
                    className="transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#24120B]/60 to-transparent" />
                  <span className="absolute top-3 left-3 rounded-md bg-[#26140C]/85 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[#DFB16B] uppercase backdrop-blur-xs">
                    {snack.category}
                  </span>
                  {inCartQty > 0 && (
                    <span className="font-mono-ticket absolute top-3 right-3 rounded-full bg-[#C88A3B] px-2.5 py-0.5 text-[11px] font-bold text-[#24120B] shadow-sm">
                      {inCartQty} in cart
                    </span>
                  )}
                </div>

                {/* Product Body */}
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-serif-display text-base font-bold leading-snug text-[#2C1810]">
                        {snack.name}
                      </h3>
                      <span className="font-mono-ticket shrink-0 rounded-lg bg-[#F2E5CE] px-2 py-0.5 text-sm font-bold text-[#7A4419] tabular-nums">
                        ₹{snack.price}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#5B3C2B]">
                      {snack.description}
                    </p>
                  </div>

                  {/* Quantity Selector + Add to Cart */}
                  <div className="mt-4 flex items-center gap-2 border-t border-[#EBDCBE] pt-3">
                    <div
                      className="flex items-center rounded-xl border border-[#CBB18D] bg-[#F5EBD9]"
                      aria-label={`Quantity for ${snack.name}`}
                    >
                      <button
                        type="button"
                        onClick={() => setDraftQty(snack.id, draftQty - 1)}
                        aria-label={`Decrease quantity for ${snack.name}`}
                        className="flex h-8 w-7 items-center justify-center text-[#3A2014] transition-colors hover:bg-[#E7D4B6] rounded-l-xl"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="font-mono-ticket w-6 text-center text-xs font-bold text-[#2C1810] tabular-nums">
                        {draftQty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDraftQty(snack.id, draftQty + 1)}
                        aria-label={`Increase quantity for ${snack.name}`}
                        className="flex h-8 w-7 items-center justify-center text-[#3A2014] transition-colors hover:bg-[#E7D4B6] rounded-r-xl"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAddClick(snack)}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 px-3 text-xs font-bold transition-all ${
                        added
                          ? 'bg-[#C88A3B] text-[#24120B]'
                          : 'bg-[#3A2014] text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]'
                      }`}
                    >
                      {added ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Added</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="h-3.5 w-3.5" />
                          <span>Add to Cart</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Snack Cart Slide-over Drawer */}
      {cartDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#190C06]/70 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Snacks & Beverages Cart"
        >
          <div className="flex h-full w-full max-w-md flex-col border-l-2 border-[#C88A3B] bg-[#FAF4E8] shadow-2xl">
            <div className="flex items-center justify-between bg-[#26140C] px-6 py-4 text-[#FAF4E8]">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-[#DFB16B]" />
                <div>
                  <h3 className="font-serif-display text-lg font-bold">Your Snack Cart</h3>
                  <p className="text-[11px] text-[#DFB16B]">
                    {totalItems} item{totalItems === 1 ? '' : 's'} &middot; Optional theatre add-on
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSetCartDrawerOpen(false)}
                aria-label="Close snack cart"
                className="rounded-full p-1.5 text-[#EAD8BE] hover:bg-[#3F2316]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {cartEntries.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <Sparkles className="h-10 w-10 text-[#C88A3B]" />
                  <h4 className="font-serif-display mt-3 text-xl font-bold text-[#2C1810]">
                    Your Snack Cart is Empty
                  </h4>
                  <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#6B4A35]">
                    Add warm caramel popcorn, chilled beverages, or value combos to enjoy with your movie.
                  </p>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {cartEntries.map(({ snack, quantity, subtotal }) => (
                    <div
                      key={snack.id}
                      className="flex items-center gap-3.5 rounded-2xl border border-[#DFC9A8] bg-[#F5EBD9] p-3"
                    >
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#D8C19F]">
                        <SnackPhoto
                          imageUrl={snack.imageUrl}
                          name={snack.name}
                          category={snack.category}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-serif-display truncate text-sm font-bold text-[#2C1810]">
                          {snack.name}
                        </p>
                        <p className="text-[11px] text-[#6B4A35]">
                          ₹{snack.price} each &middot; {snack.category}
                        </p>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <div className="flex items-center rounded-lg border border-[#CBB18D] bg-[#FAF4E8]">
                            <button
                              type="button"
                              onClick={() => onUpdateCartQty(snack.id, quantity - 1)}
                              aria-label={`Decrease ${snack.name}`}
                              className="flex h-6 w-6 items-center justify-center text-[#3A2014] hover:bg-[#EFE2CA] rounded-l-lg"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="font-mono-ticket w-6 text-center text-xs font-bold text-[#2C1810]">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateCartQty(snack.id, Math.min(10, quantity + 1))}
                              aria-label={`Increase ${snack.name}`}
                              className="flex h-6 w-6 items-center justify-center text-[#3A2014] hover:bg-[#EFE2CA] rounded-r-lg"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="font-mono-ticket text-xs font-bold text-[#2C1810]">
                              ₹{subtotal.toFixed(2)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onRemoveSnack(snack.id)}
                              aria-label={`Remove ${snack.name}`}
                              className="rounded-lg p-1 text-[#8C2F1B] hover:bg-[#FBEAE3]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cartEntries.length > 0 && (
              <div className="border-t border-[#D8C19F] bg-[#EFE2CA] p-5">
                <div className="flex items-center justify-between text-sm font-bold text-[#2C1810]">
                  <span>Snacks Subtotal</span>
                  <span className="font-mono-ticket text-lg text-[#8C521E]">
                    ₹{cartSubtotal.toFixed(2)}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#6B4A35]">
                  Snacks are automatically included in your movie ticket checkout summary.
                </p>

                <div className="mt-4 flex gap-2.5">
                  <button
                    type="button"
                    onClick={onClearCart}
                    className="rounded-full border border-[#8C521E] px-4 py-2.5 text-xs font-semibold text-[#3A2014] hover:bg-[#E4D1B0]"
                  >
                    Clear
                  </button>
                  {onProceedToBooking ? (
                    <button
                      type="button"
                      onClick={() => {
                        onSetCartDrawerOpen(false);
                        onProceedToBooking();
                      }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#3A2014] py-2.5 text-xs font-bold text-[#FAF4E8] hover:bg-[#C88A3B] hover:text-[#24120B]"
                    >
                      <Ticket className="h-3.5 w-3.5" />
                      <span>Book Movie with Snacks</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSetCartDrawerOpen(false)}
                      className="flex-1 rounded-full bg-[#3A2014] py-2.5 text-xs font-bold text-[#FAF4E8]"
                    >
                      Done
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
