import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  ChefHat,
  ChevronDown,
  LayoutGrid,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wifi,
  Zap,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { AuroraGLSL } from '../components/reactbits/AuroraGLSL';
import { Orb3D } from '../components/reactbits/Orb3D';
import { BlurText } from '../components/reactbits/BlurText';
import { ShinyText } from '../components/reactbits/ShinyText';
import { SpotlightCard } from '../components/reactbits/SpotlightCard';
import { TiltedCard } from '../components/reactbits/TiltedCard';
import { AnimatedContent } from '../components/reactbits/AnimatedContent';
import { CountUp } from '../components/reactbits/CountUp';
import { Magnet } from '../components/reactbits/Magnet';
import { DineYatraLogo } from '../components/DineYatraLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { Footer } from '../components/Footer';

const LOOP_STEPS = [
  { id: '01', label: 'QR Order', desc: 'Guest orders from mobile' },
  { id: '02', label: 'KDS Ticket', desc: 'Routed to station board' },
  { id: '03', label: 'Load Rises', desc: 'Bottleneck-weighted score' },
  { id: '04', label: '2+2 Merge', desc: 'Adjacent tables pair live' },
  { id: '05', label: 'ETA Updates', desc: 'Streamed via WebSocket' },
];

export const LandingPage: React.FC = () => {
  const { theme } = useTheme();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="relative min-h-screen bg-[var(--surface-bg)] text-[var(--text-primary)]">
      {/* Apple-minimal floating header */}
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
          scrolled
            ? 'surface-glass border-b border-[var(--border-subtle)]'
            : 'border-b border-transparent bg-transparent'
        }`}
      >
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link to="/" className="flex items-center gap-2 text-[var(--text-primary)]">
            <DineYatraLogo className="h-5 w-5" />
            <span className="text-sm font-semibold tracking-tight">DineYatra</span>
          </Link>

          <nav className="hidden items-center gap-7 text-xs font-medium text-[var(--text-secondary)] md:flex">
            <a href="#features" className="transition-colors hover:text-[var(--text-primary)]">
              Features
            </a>
            <a href="#architecture" className="transition-colors hover:text-[var(--text-primary)]">
              Closed Loop
            </a>
            <a href="#try-now" className="transition-colors hover:text-[var(--text-primary)]">
              Try Now
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Link
              to="/host"
              className="hidden rounded-full bg-[var(--text-primary)] px-3.5 py-1.5 text-xs font-medium text-[var(--surface-bg)] transition-opacity hover:opacity-85 sm:inline-flex"
            >
              Open Console
            </Link>
          </div>
        </div>
      </header>

      {/* HERO — 3D GLSL Aurora + Raymarched Spatial Glass Orb + Centered DineYatra */}
      <section className="relative flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-6 pt-20 pb-14">
        <AuroraGLSL theme={theme} />

        {/* Subtle centered 3D spatial-glass orb floating behind the brand name */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Orb3D
            theme={theme}
            className="h-[min(78vw,640px)] w-[min(78vw,640px)] opacity-90 transition-opacity duration-500"
          />
        </div>

        {/* Fine vignette for effortless typography legibility */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              theme === 'dark'
                ? 'radial-gradient(circle at 50% 48%, rgba(5,5,7,0.18) 0%, rgba(5,5,7,0.52) 65%, rgba(5,5,7,0.92) 100%)'
                : 'radial-gradient(circle at 50% 48%, rgba(245,245,247,0.12) 0%, rgba(245,245,247,0.45) 68%, rgba(245,245,247,0.92) 100%)',
          }}
        />

        <div className="relative z-10 mx-auto flex max-w-4xl flex-col items-center text-center">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="surface-glass mb-7 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
            <ShinyText text="Kitchen-Aware Seating Intelligence" />
          </motion.div>

          <h1 className="text-[clamp(3.6rem,11vw,8.4rem)] leading-[0.94] font-semibold tracking-[-0.048em] text-[var(--text-primary)]">
            <BlurText text="DineYatra" animateBy="letters" delay={0.055} className="justify-center" />
          </h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.38, ease: [0.22, 1, 0.36, 1] }}
            className="mt-6 max-w-xl text-base leading-relaxed font-normal text-[var(--text-secondary)] sm:text-xl"
          >
            Every table listens to the kitchen. Real-time load scoring, adaptive 2+2 merging, and live guest ETAs —
            orchestrated in one calm workspace.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.52, ease: [0.22, 1, 0.36, 1] }}
            className="mt-10 flex flex-wrap items-center justify-center gap-3.5"
          >
            <Magnet>
              <a
                href="#try-now"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-[var(--text-primary)] px-7 text-sm font-medium text-[var(--surface-bg)] shadow-lg shadow-black/15 transition-opacity hover:opacity-88"
              >
                Try Now
                <ArrowRight className="h-4 w-4" />
              </a>
            </Magnet>
            <Magnet>
              <a
                href="#features"
                className="surface-glass inline-flex h-12 items-center gap-2 rounded-full px-6 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
              >
                Explore Features
              </a>
            </Magnet>
          </motion.div>
        </div>

        {/* Scroll indicator */}
        <motion.a
          href="#metrics"
          aria-label="Scroll to features"
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.65, y: [0, 6, 0] }}
          transition={{ opacity: { delay: 0.9 }, y: { duration: 2.2, repeat: Infinity, ease: 'easeInOut' } }}
          className="absolute bottom-7 left-1/2 z-10 -translate-x-1/2 text-[var(--text-secondary)]"
        >
          <ChevronDown className="h-5 w-5" strokeWidth={1.6} />
        </motion.a>
      </section>

      {/* METRICS STRIP — Calm, tabular, monochrome */}
      <section id="metrics" className="border-y border-[var(--border-subtle)] bg-[var(--surface-bg)] px-6 py-14">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 md:grid-cols-4">
          {[
            { value: 4, suffix: '', label: 'Role views in one SPA', sub: 'Host · KDS · Guest · Owner' },
            { value: 10, suffix: '', label: 'Smart tables modeled', sub: '4 mergeable 2+2 pairs' },
            { value: 36, suffix: '%', label: 'Lower simulated wait', sub: 'SimPy rush benchmark*' },
            { value: 100, suffix: '%', label: 'Policy-compliant reviews', sub: 'Zero review gating' },
          ].map((item, i) => (
            <AnimatedContent key={item.label} delay={i * 0.06} className="text-center md:text-left">
              <div className="text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-4xl">
                <CountUp to={item.value} suffix={item.suffix} />
              </div>
              <p className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">{item.label}</p>
              <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">{item.sub}</p>
            </AnimatedContent>
          ))}
        </div>
      </section>

      {/* FEATURES BENTO — Apple HIG + React Bits SpotlightCard & TiltedCard */}
      <section id="features" className="px-6 py-28 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <AnimatedContent className="max-w-2xl">
            <p className="text-xs font-semibold tracking-[0.14em] text-[var(--accent)] uppercase">Features</p>
            <h2 className="mt-3 text-4xl font-semibold tracking-[-0.035em] text-[var(--text-primary)] sm:text-5xl">
              <BlurText text="Built for calm precision during peak rush." delay={0.04} />
            </h2>
            <p className="mt-4 text-base leading-relaxed text-[var(--text-secondary)]">
              One synchronized interface replaces paper waitlists, blind seating guesses, and overwhelmed kitchen
              rails.
            </p>
          </AnimatedContent>

          <div className="mt-16 grid gap-5 md:grid-cols-12">
            {/* Hero feature: Host Floor Map & 2+2 Merge */}
            <AnimatedContent delay={0.04} className="md:col-span-7">
              <TiltedCard maxTilt={4} className="h-full">
                <SpotlightCard className="flex h-full flex-col justify-between p-8 sm:p-10">
                  <div>
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] text-[var(--text-primary)]">
                      <LayoutGrid className="h-5 w-5" strokeWidth={1.6} />
                    </div>
                    <h3 className="mt-6 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                      Live Floor Map &amp; 2+2 Merge
                    </h3>
                    <p className="mt-2.5 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
                      When a group of four arrives, DineYatra pairs adjacent two-seaters like T3 + T4 automatically
                      instead of wasting your six-seater — synced live with accessibility and quiet-zone filters.
                    </p>
                  </div>

                  {/* Minimal interactive floor preview */}
                  <div className="apple-grid-bg mt-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] p-6">
                    <div className="flex items-center justify-center gap-4">
                      <div className="flex h-16 w-24 flex-col items-center justify-center rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)]">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">T3</span>
                        <span className="text-[10px] text-[var(--text-secondary)]">2 seats</span>
                      </div>
                      <motion.div
                        animate={{ scaleX: [0.85, 1.15, 0.85], opacity: [0.55, 1, 0.55] }}
                        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                        className="flex items-center gap-1 text-[var(--accent)]"
                      >
                        <span className="h-0.5 w-8 rounded-full bg-[var(--accent)]" />
                        <Sparkles className="h-3.5 w-3.5" />
                        <span className="h-0.5 w-8 rounded-full bg-[var(--accent)]" />
                      </motion.div>
                      <div className="flex h-16 w-24 flex-col items-center justify-center rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)]">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">T4</span>
                        <span className="text-[10px] text-[var(--text-secondary)]">2 seats</span>
                      </div>
                    </div>
                    <div className="mt-4 flex items-center justify-between text-[11px] text-[var(--text-tertiary)]">
                      <span>MERGED · 4 seats allocated</span>
                      <Link to="/host" className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline">
                        Open Host <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                </SpotlightCard>
              </TiltedCard>
            </AnimatedContent>

            {/* Kitchen Display System */}
            <AnimatedContent delay={0.1} className="md:col-span-5">
              <SpotlightCard className="flex h-full flex-col justify-between p-8">
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] text-[var(--text-primary)]">
                    <ChefHat className="h-5 w-5" strokeWidth={1.6} />
                  </div>
                  <h3 className="mt-6 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                    Station-Aware KDS
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                    Every QR order splits cleanly across Grill, Fryer, Curry, and Drinks. Advancing a ticket recalculates
                    kitchen load and guest ETAs instantly.
                  </p>
                </div>
                <div className="mt-8 space-y-2.5">
                  {[
                    { code: 'T1', item: 'Paneer Tikka · Grill', status: 'COOKING' },
                    { code: 'T7', item: 'Crispy Corn · Fryer', status: 'READY' },
                    { code: 'T1', item: 'Veg Biryani · Curry', status: 'NEW' },
                  ].map((tk) => (
                    <div
                      key={`${tk.code}-${tk.item}`}
                      className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-semibold text-[var(--text-primary)]">{tk.code}</span>
                        <span className="text-[var(--text-secondary)]">{tk.item}</span>
                      </div>
                      <span
                        className={`text-[10px] font-semibold tracking-wide ${
                          tk.status === 'READY'
                            ? 'text-[var(--status-ok)]'
                            : tk.status === 'COOKING'
                              ? 'text-[var(--status-warn)]'
                              : 'text-[var(--accent)]'
                        }`}
                      >
                        {tk.status}
                      </span>
                    </div>
                  ))}
                </div>
              </SpotlightCard>
            </AnimatedContent>

            {/* Guest QR + Live ETA + Mini-Game */}
            <AnimatedContent delay={0.12} className="md:col-span-5">
              <SpotlightCard className="flex h-full flex-col justify-between p-8">
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] text-[var(--text-primary)]">
                    <Smartphone className="h-5 w-5" strokeWidth={1.6} />
                  </div>
                  <h3 className="mt-6 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                    Mobile QR Companion
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                    No app install. Guests browse the menu, watch a live ETA range, copy WiFi in one tap, call a waiter,
                    play Spice Tap (auto-pauses on food ready), and rate their visit.
                  </p>
                </div>
                <div className="mt-8 flex flex-wrap gap-2 text-xs text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-bg)] px-3 py-1.5">
                    <Wifi className="h-3.5 w-3.5" /> One-tap WiFi
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-bg)] px-3 py-1.5">
                    <Zap className="h-3.5 w-3.5" /> Live ETA
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-bg)] px-3 py-1.5">
                    <ShieldCheck className="h-3.5 w-3.5" /> Fair Reviews
                  </span>
                </div>
              </SpotlightCard>
            </AnimatedContent>

            {/* Owner Rush Lab */}
            <AnimatedContent delay={0.16} className="md:col-span-7">
              <TiltedCard maxTilt={4} className="h-full">
                <SpotlightCard className="flex h-full flex-col justify-between p-8 sm:p-10">
                  <div>
                    <div className="flex items-center justify-between gap-4">
                      <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] text-[var(--text-primary)]">
                        <BarChart3 className="h-5 w-5" strokeWidth={1.6} />
                      </div>
                      <span className="rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[10px] font-medium tracking-wider text-[var(--text-tertiary)] uppercase">
                        SimPy · Simulated Data
                      </span>
                    </div>
                    <h3 className="mt-6 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                      Rush Benchmark Lab
                    </h3>
                    <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-[var(--text-secondary)]">
                      Stress-test synthetic Poisson dinner rushes directly inside the Owner Lab. Compare naive
                      First-Fit seating against DineYatra load-aware allocation side by side — peak load, P95 wait, and
                      seat waste.
                    </p>
                  </div>

                  {/* Clean Apple bar comparison */}
                  <div className="mt-8 space-y-4">
                    <div>
                      <div className="mb-1.5 flex justify-between text-xs">
                        <span className="text-[var(--text-secondary)]">First-Fit Baseline (Peak Load)</span>
                        <span className="font-medium tabular-nums text-[var(--text-primary)]">104%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <motion.div
                          initial={{ width: 0 }}
                          whileInView={{ width: '96%' }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                          className="h-full rounded-full bg-[var(--text-tertiary)]"
                        />
                      </div>
                    </div>
                    <div>
                      <div className="mb-1.5 flex justify-between text-xs">
                        <span className="text-[var(--text-primary)] font-medium">DineYatra Load-Aware (Peak Load)</span>
                        <span className="font-semibold tabular-nums text-[var(--accent)]">79%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <motion.div
                          initial={{ width: 0 }}
                          whileInView={{ width: '74%' }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.9, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
                          className="h-full rounded-full bg-[var(--accent)]"
                        />
                      </div>
                    </div>
                  </div>
                </SpotlightCard>
              </TiltedCard>
            </AnimatedContent>
          </div>
        </div>
      </section>

      {/* CLOSED LOOP ARCHITECTURE */}
      <section
        id="architecture"
        className="border-y border-[var(--border-subtle)] bg-[var(--surface-elevated)]/40 px-6 py-24 sm:px-8"
      >
        <div className="mx-auto max-w-6xl">
          <AnimatedContent className="text-center">
            <p className="text-xs font-semibold tracking-[0.14em] text-[var(--text-tertiary)] uppercase">
              Closed Loop
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl">
              From order tap to table adaptation.
            </h2>
          </AnimatedContent>

          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {LOOP_STEPS.map((step, i) => (
              <AnimatedContent key={step.id} delay={i * 0.06}>
                <div className="surface-card h-full rounded-2xl p-5">
                  <span className="font-mono text-[11px] text-[var(--text-tertiary)]">{step.id}</span>
                  <h3 className="mt-3 text-base font-semibold tracking-tight text-[var(--text-primary)]">
                    {step.label}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{step.desc}</p>
                </div>
              </AnimatedContent>
            ))}
          </div>
        </div>
      </section>

      {/* TRY NOW — Direct Role Launchpad */}
      <section id="try-now" className="relative overflow-hidden px-6 py-28 sm:px-8">
        <div className="mx-auto max-w-5xl text-center">
          <AnimatedContent>
            <p className="text-xs font-semibold tracking-[0.14em] text-[var(--accent)] uppercase">Try Now</p>
            <h2 className="mt-3 text-4xl font-semibold tracking-[-0.04em] text-[var(--text-primary)] sm:text-6xl">
              Experience the live loop.
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-base text-[var(--text-secondary)]">
              Open each role view in seconds. Works seamlessly against the FastAPI + WebSocket backend or in zero-setup
              local simulation mode.
            </p>
          </AnimatedContent>

          <div className="mt-12 grid gap-4 text-left sm:grid-cols-2 lg:grid-cols-4">
            {[
              { to: '/guest', title: 'Guest QR', desc: 'Order, ETA, WiFi & game', icon: Smartphone },
              { to: '/host', title: 'Host Map', desc: 'Floor SVG & 2+2 merge', icon: LayoutGrid },
              { to: '/kds', title: 'Kitchen KDS', desc: 'New → Cooking → Ready', icon: ChefHat },
              { to: '/owner', title: 'Owner Lab', desc: 'Charts & Rush simulator', icon: BarChart3 },
            ].map((role, i) => {
              const Icon = role.icon;
              return (
                <AnimatedContent key={role.to} delay={i * 0.05}>
                  <Link to={role.to} className="group block h-full">
                    <SpotlightCard className="flex h-full flex-col justify-between p-6 transition-transform duration-300 group-hover:-translate-y-1">
                      <div className="flex items-center justify-between">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-bg)]">
                          <Icon className="h-4 w-4 text-[var(--text-primary)]" strokeWidth={1.7} />
                        </div>
                        <ArrowUpRight className="h-4 w-4 text-[var(--text-tertiary)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--text-primary)]" />
                      </div>
                      <div className="mt-8">
                        <h3 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                          {role.title}
                        </h3>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">{role.desc}</p>
                      </div>
                    </SpotlightCard>
                  </Link>
                </AnimatedContent>
              );
            })}
          </div>

          <AnimatedContent delay={0.18} className="mt-12">
            <Magnet>
              <Link
                to="/host"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-[var(--text-primary)] px-8 text-sm font-medium text-[var(--surface-bg)] transition-opacity hover:opacity-88"
              >
                Launch DineYatra Demo
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Magnet>
          </AnimatedContent>
        </div>
      </section>

      <Footer />
    </div>
  );
};
