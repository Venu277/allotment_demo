import React, { useMemo, useState } from 'react';
import { Bell, Check, Copy, Minus, Plus, QrCode, ShoppingBag, Star, Wifi, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import { AppShell } from '../components/AppShell';
import { EtaBadge } from '../components/EtaBadge';
import { MiniGame } from '../components/MiniGame';
import { useDineYatra } from '../context/DineYatraContext';

const CATEGORIES = ['All', 'Starter', 'Main', 'Bread', 'Drink'];
const QUICK_TAGS = ['Fast service', 'Great food', 'Quiet zone', 'Wait time'];

type MobileTab = 'menu' | 'play' | 'rate';

export const GuestPage: React.FC = () => {
  const {
    state,
    menu,
    activeGuestPartyId,
    setActiveGuestPartyId,
    placeOrder,
    callWaiter,
    submitFeedback,
  } = useDineYatra();

  const [category, setCategory] = useState('All');
  const [tableCode, setTableCode] = useState('T1');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [wifiCopied, setWifiCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>('menu');

  // Policy-compliant Rating screen state
  const [stars, setStars] = useState(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [feedbackUrl, setFeedbackUrl] = useState<string | null>(null);
  const [feedbackAlerted, setFeedbackAlerted] = useState(false);

  const activeParty = state.parties.find((p) => p.id === activeGuestPartyId) ?? state.parties[0];
  const guestUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${import.meta.env.BASE_URL}guest`
      : 'https://venu277.github.io/allotment_demo/guest';

  const filteredMenu = useMemo(
    () => (category === 'All' ? menu : menu.filter((m) => m.category === category)),
    [category, menu],
  );

  const cartItems = useMemo(
    () =>
      Object.entries(cart)
        .filter(([, qty]) => qty > 0)
        .map(([id, qty]) => ({ item: menu.find((m) => m.id === id)!, qty }))
        .filter((row) => Boolean(row.item)),
    [cart, menu],
  );

  const cartTotal = useMemo(() => cartItems.reduce((sum, r) => sum + r.item.price_inr * r.qty, 0), [cartItems]);
  const cartCount = useMemo(() => cartItems.reduce((sum, r) => sum + r.qty, 0), [cartItems]);

  const updateQty = (id: string, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[id] ?? 0) + delta);
      if (next === 0) {
        const { [id]: _, ...rest } = prev;
        return rest;
      }
      return { ...prev, [id]: next };
    });
  };

  const handleSubmitOrder = async () => {
    if (cartItems.length === 0) return;
    setSubmitting(true);
    try {
      await placeOrder({
        party_id: activeParty?.id ?? null,
        table_code: tableCode,
        items: cartItems.map((r) => ({ menu_item_id: r.item.id, quantity: r.qty })),
      });
      setCart({});
    } finally {
      setSubmitting(false);
    }
  };

  const copyWifi = async () => {
    if (!state.venue.wifi_password) return;
    try {
      await navigator.clipboard.writeText(state.venue.wifi_password);
    } catch {
      // clipboard fallback
    }
    setWifiCopied(true);
    window.setTimeout(() => setWifiCopied(false), 2200);
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stars) return;
    const composed = [selectedTags.join(', '), comment.trim()].filter(Boolean).join(' · ');
    const res = await submitFeedback({ party_id: activeParty?.id ?? null, stars, comment: composed });
    setFeedbackUrl(res.google_review_url);
    setFeedbackAlerted(res.manager_alerted);
  };

  return (
    <AppShell
      title="Guest QR"
      subtitle={`Table ${tableCode} · ${state.venue.name}`}
      headerRight={
        <div className="flex items-center gap-2">
          <EtaBadge etaMin={activeParty?.eta_min ?? null} etaMax={activeParty?.eta_max ?? null} />
          <button
            type="button"
            onClick={() => setShowQr(true)}
            aria-label="Show table QR code"
            title="Show table QR code"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <QrCode className="h-3.5 w-3.5" />
          </button>
        </div>
      }
    >
      {/* Mobile-only segmented control */}
      <div className="mb-4 grid grid-cols-3 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-1 lg:hidden">
        {(
          [
            { id: 'menu', label: 'Menu' },
            { id: 'play', label: 'Play' },
            { id: 'rate', label: 'Rate' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMobileTab(tab.id)}
            className={`cursor-pointer rounded-full py-1.5 text-xs font-medium transition-colors ${
              mobileTab === tab.id ? 'bg-[var(--text-primary)] text-[var(--surface-bg)]' : 'text-[var(--text-secondary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-12">
        {/* Main Menu Column */}
        <div className={`space-y-5 lg:col-span-7 ${mobileTab === 'menu' ? 'block' : 'hidden lg:block'}`}>
          {/* Table selector & quick utilities */}
          <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Table code"
                value={tableCode}
                onChange={(e) => setTableCode(e.target.value)}
                className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-bg)] px-3 py-1.5 text-xs font-medium outline-none"
              >
                {state.tables.map((t) => (
                  <option key={t.id} value={t.code}>
                    {t.code} ({t.seats}s)
                  </option>
                ))}
              </select>
              <select
                aria-label="Active party"
                value={activeParty?.id ?? ''}
                onChange={(e) => setActiveGuestPartyId(e.target.value)}
                className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-bg)] px-3 py-1.5 text-xs font-medium outline-none"
              >
                {state.parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() =>
                void callWaiter({ party_id: activeParty?.id, table_code: tableCode, reason: 'Water / Assistance' })
              }
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-bg)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
            >
              <Bell className="h-3.5 w-3.5" />
              Call Waiter
            </button>
          </div>

          {/* Category filter pills */}
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  category === cat
                    ? 'bg-[var(--text-primary)] text-[var(--surface-bg)]'
                    : 'border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Menu items */}
          <div className="space-y-2.5">
            {filteredMenu.map((item) => {
              const qty = cart[item.id] ?? 0;
              return (
                <div
                  key={item.id}
                  className="surface-card flex items-center justify-between gap-4 rounded-2xl px-4 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--text-primary)]">{item.name}</p>
                    <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">
                      {item.station_name} · ~{Math.round(item.prep_sec / 60)} min ·{' '}
                      <span className="font-medium tabular-nums text-[var(--text-secondary)]">₹{item.price_inr}</span>
                    </p>
                  </div>

                  {qty === 0 ? (
                    <button
                      type="button"
                      onClick={() => updateQty(item.id, 1)}
                      className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-strong)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--text-primary)] hover:text-[var(--surface-bg)]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add
                    </button>
                  ) : (
                    <div className="flex shrink-0 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface-bg)] p-0.5">
                      <button
                        type="button"
                        onClick={() => updateQty(item.id, -1)}
                        aria-label={`Remove ${item.name}`}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--surface-subtle)]"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-[16px] text-center text-xs font-semibold tabular-nums">{qty}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.id, 1)}
                        aria-label={`Add ${item.name}`}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--surface-subtle)]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Mobile inline submit card when cart has items */}
          {cartItems.length > 0 && (
            <div className="surface-card rounded-3xl p-4 lg:hidden">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span>
                  {cartCount} item{cartCount > 1 ? 's' : ''}
                </span>
                <span className="tabular-nums">₹{cartTotal}</span>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmitOrder()}
                className="mt-3 w-full cursor-pointer rounded-full bg-[var(--text-primary)] py-2.5 text-xs font-medium text-[var(--surface-bg)] disabled:opacity-50"
              >
                {submitting ? 'Sending to Kitchen…' : 'Send Order to Kitchen'}
              </button>
            </div>
          )}
        </div>

        {/* Side Column: Cart + WiFi + MiniGame + Policy-Compliant Rating */}
        <div className="space-y-5 lg:col-span-5">
          {/* Desktop Cart */}
          <div className="surface-card hidden rounded-3xl p-5 lg:block">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-2 text-sm font-semibold">
                <ShoppingBag className="h-4 w-4" /> Your Order
              </h2>
              <span className="text-xs tabular-nums text-[var(--text-tertiary)]">{cartCount} items</span>
            </div>

            {cartItems.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-[var(--border-subtle)] p-5 text-center text-xs text-[var(--text-tertiary)]">
                Add items to trigger live KDS tickets and kitchen load scoring.
              </p>
            ) : (
              <>
                <div className="mt-4 space-y-2">
                  {cartItems.map(({ item, qty }) => (
                    <div key={item.id} className="flex items-center justify-between text-xs">
                      <span className="text-[var(--text-primary)]">
                        {qty}× {item.name}
                      </span>
                      <span className="tabular-nums text-[var(--text-secondary)]">₹{item.price_inr * qty}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-sm font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums">₹{cartTotal}</span>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmitOrder()}
                  className="mt-4 w-full cursor-pointer rounded-full bg-[var(--text-primary)] py-2.5 text-xs font-medium text-[var(--surface-bg)] transition-opacity hover:opacity-88 disabled:opacity-50"
                >
                  {submitting ? 'Sending to Kitchen…' : 'Send Order to Kitchen'}
                </button>
              </>
            )}
          </div>

          {/* WiFi + MiniGame (mobile Play tab or always on desktop) */}
          <div className={`space-y-5 ${mobileTab === 'play' ? 'block' : 'hidden lg:block'}`}>
            <div className="surface-card flex items-center justify-between gap-3 rounded-3xl p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-bg)]">
                  <Wifi className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">{state.venue.wifi_ssid}</p>
                  <p className="font-mono text-[11px] text-[var(--text-tertiary)]">
                    {state.venue.wifi_password ?? 'Ask host for Wi-Fi password'}
                  </p>
                </div>
              </div>
              {state.venue.wifi_password && (
                <button
                  type="button"
                  onClick={() => void copyWifi()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium hover:border-[var(--border-strong)]"
                >
                  {wifiCopied ? (
                    <Check className="h-3.5 w-3.5 text-[var(--status-ok)]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {wifiCopied ? 'Copied' : 'Copy'}
                </button>
              )}
            </div>

            <MiniGame partyId={activeParty?.id ?? 'p_arjun'} />
          </div>

          {/* Policy-Compliant Rating Screen (mobile Rate tab or always on desktop) */}
          <form
            onSubmit={handleRating}
            className={`surface-card rounded-3xl p-5 ${mobileTab === 'rate' ? 'block' : 'hidden lg:block'}`}
          >
            <h3 className="text-sm font-semibold">Rate Your Visit</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-tertiary)]">
              Policy-compliant: the public Google Review link is shown equally to every guest (1–5★). Ratings of 1–3★
              additionally notify the manager on duty.
            </p>
            <div className="mt-3 flex gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setStars(n)}
                  aria-label={`Rate ${n} stars`}
                  className="cursor-pointer rounded-full p-1 transition-transform hover:scale-110"
                >
                  <Star
                    className={`h-6 w-6 ${
                      n <= stars
                        ? 'fill-[var(--text-primary)] text-[var(--text-primary)]'
                        : 'text-[var(--text-tertiary)]'
                    }`}
                  />
                </button>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {QUICK_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>

            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Optional note for our kitchen or host…"
              className="mt-3 w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] px-3 py-2 text-xs outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={!stars}
              className="mt-3 w-full cursor-pointer rounded-full bg-[var(--text-primary)] py-2.5 text-xs font-medium text-[var(--surface-bg)] transition-opacity hover:opacity-88 disabled:opacity-35"
            >
              Submit Rating
            </button>

            {feedbackUrl && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] p-3.5 text-xs"
              >
                <p className="font-medium text-[var(--text-primary)]">
                  {feedbackAlerted ? 'Manager notified so we can make this right.' : 'Thank you for dining with us!'}
                </p>
                <a
                  href={feedbackUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-block font-medium text-[var(--accent)] hover:underline"
                >
                  Leave a public Google Review →
                </a>
              </motion.div>
            )}
          </form>
        </div>
      </div>

      {/* Scannable QR Modal */}
      <AnimatePresence>
        {showQr && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={() => setShowQr(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              onClick={(e) => e.stopPropagation()}
              className="surface-card w-full max-w-xs rounded-3xl p-6 text-center shadow-2xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="text-sm font-semibold">Table {tableCode} QR</span>
                <button
                  type="button"
                  onClick={() => setShowQr(false)}
                  aria-label="Close QR dialog"
                  className="cursor-pointer text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mx-auto inline-flex rounded-2xl bg-white p-4">
                <QRCodeSVG value={guestUrl} size={184} />
              </div>
              <p className="mt-4 text-xs text-[var(--text-secondary)]">
                Scan from any phone to open the live Guest QR menu.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppShell>
  );
};
