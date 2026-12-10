"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Building2, MapPin } from "lucide-react";
import AbangersLogo from "@/components/AbangersLogo";
import LandlordAuthModal from "@/components/LandlordAuthModal";
import ThemeToggle from "@/components/ThemeToggle";
import type { PublicHomeStats } from "@/lib/home-stats";
import { cn } from "@/lib/utils";
import type { SignUpRole } from "@/lib/validations/auth";
import type { ListingPreview } from "@/types/listing";
import "./home-showcase.css";

interface AbangFontPreset {
  fontFamily: string;
  fontStyle: "italic" | "normal";
  fontWeight: number;
  letterSpacing: string;
}

const ABANG_FONTS: readonly AbangFontPreset[] = [
  {
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontStyle: "italic",
    fontWeight: 600,
    letterSpacing: "-0.02em",
  },
  {
    fontFamily: '"Segoe UI", system-ui, sans-serif',
    fontStyle: "normal",
    fontWeight: 800,
    letterSpacing: "-0.035em",
  },
  {
    fontFamily: 'Consolas, "Courier New", ui-monospace, monospace',
    fontStyle: "normal",
    fontWeight: 600,
    letterSpacing: "-0.04em",
  },
  {
    fontFamily: '"Palatino Linotype", "Book Antiqua", Palatino, serif',
    fontStyle: "italic",
    fontWeight: 700,
    letterSpacing: "-0.01em",
  },
  {
    fontFamily: '"Trebuchet MS", Tahoma, sans-serif',
    fontStyle: "normal",
    fontWeight: 700,
    letterSpacing: "-0.02em",
  },
];

const CEBU_AREAS = [
  { label: "Talamban", query: "Talamban" },
  { label: "Lahug & IT Park", query: "Lahug" },
  { label: "Urgello", query: "Urgello" },
  { label: "Mabolo", query: "Mabolo" },
  { label: "Mandaue", query: "Mandaue" },
] as const;

const HOW_IT_WORKS_STEPS = [
  {
    number: "01",
    title: "Search Nearby",
    description:
      "Filter Cebu boarding houses by rent, amenities, and walking distance on the map.",
  },
  {
    number: "02",
    title: "Book a Visit",
    description:
      "Pick a schedule and message verified landlords directly before committing.",
  },
  {
    number: "03",
    title: "Reserve & Move In",
    description:
      "Confirm your room booking online and keep your rental details in one place.",
  },
] as const;

const PAGE_LABELS = [
  "Page 1: Home",
  "Page 2: Highlights",
  "Page 3: Steps",
  "Page 4: Start",
] as const;

const STEP_COUNT = HOW_IT_WORKS_STEPS.length;

function subscribeReducedMotion(onStoreChange: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onStoreChange);
  return () => mq.removeEventListener("change", onStoreChange);
}

function getReducedMotionSnapshot() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

interface AuthModalState {
  open: boolean;
  mode: "login" | "signup";
  role: SignUpRole;
}

export default function HomeShowcase({
  stats,
  previewListings = [],
}: {
  stats: PublicHomeStats;
  previewListings?: ListingPreview[];
}) {
  const [authModal, setAuthModal] = useState<AuthModalState>({
    open: false,
    mode: "login",
    role: "landlord",
  });

  const prefersReduced = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false,
  );
  const [activePage, setActivePage] = useState(0);
  const [heroInView, setHeroInView] = useState(true);
  const [revealedSections, setRevealedSections] = useState<boolean[]>([
    true,
    true,
    true,
    true,
  ]);

  // Typographic cross-dissolve for "abang."
  const [activeLayer, setActiveLayer] = useState<"a" | "b">("a");
  const [layerAFreq, setLayerAFreq] = useState(0);
  const [layerBFreq, setLayerBFreq] = useState(0);

  // Metrics section count-up state
  const [metricsPlayed, setMetricsPlayed] = useState(false);
  const [animatedProgress, setAnimatedProgress] = useState(0);

  // Horizontal 01-02-03 step pan state
  const [activeStep, setActiveStep] = useState(0);
  const [trackIndex, setTrackIndex] = useState(0);
  const [isTrackImmediate, setIsTrackImmediate] = useState(false);
  const [stepsHovered, setStepsHovered] = useState(false);

  const pageRefs = useRef<(HTMLElement | null)[]>([null, null, null, null]);
  const scrollRafRef = useRef<number | null>(null);
  const stepWrapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stepPanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const metricsRafRef = useRef<number | null>(null);
  const trackIndexRef = useRef(0);
  const activeStepRef = useRef(0);

  useEffect(() => {
    trackIndexRef.current = trackIndex;
  }, [trackIndex]);

  useEffect(() => {
    activeStepRef.current = activeStep;
  }, [activeStep]);

  const openAuth = useCallback((mode: "login" | "signup", role: SignUpRole) => {
    setAuthModal({ open: true, mode, role });
  }, []);

  const closeAuth = useCallback(() => {
    setAuthModal((prev) => ({ ...prev, open: false }));
  }, []);

  const cancelProgrammaticScroll = useCallback(() => {
    if (scrollRafRef.current !== null) {
      cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = null;
    }
  }, []);

  const smoothScrollToPage = useCallback(
    (idx: number) => {
      const target = pageRefs.current[idx];
      if (!target) return;
      setActivePage(idx);
      setRevealedSections((prev) => {
        if (prev[idx]) return prev;
        const next = [...prev];
        next[idx] = true;
        return next;
      });

      if (prefersReduced) {
        window.scrollTo(0, target.offsetTop);
        return;
      }

      cancelProgrammaticScroll();
      const startY = window.scrollY || window.pageYOffset || 0;
      const delta = target.offsetTop - startY;
      const durationMs = 900;
      const start = performance.now();

      const frame = (now: number) => {
        const u = Math.min(1, (now - start) / durationMs);
        const eased =
          u < 0.5 ? 16 * Math.pow(u, 5) : 1 - Math.pow(-2 * u + 2, 5) / 2;
        window.scrollTo(0, startY + delta * eased);
        if (u < 1) {
          scrollRafRef.current = requestAnimationFrame(frame);
        } else {
          scrollRafRef.current = null;
        }
      };

      scrollRafRef.current = requestAnimationFrame(frame);
    },
    [cancelProgrammaticScroll, prefersReduced],
  );

  // Cancel programmatic dot scroll when user touches/wheels
  useEffect(() => {
    window.addEventListener("wheel", cancelProgrammaticScroll, {
      passive: true,
    });
    window.addEventListener("touchstart", cancelProgrammaticScroll, {
      passive: true,
    });
    return () => {
      cancelProgrammaticScroll();
      window.removeEventListener("wheel", cancelProgrammaticScroll);
      window.removeEventListener("touchstart", cancelProgrammaticScroll);
    };
  }, [cancelProgrammaticScroll]);

  // Cross-dissolve "abang." across font presets
  useEffect(() => {
    if (prefersReduced) return;
    let fontIdx = 0;
    let isLayerAActive = true;

    const timer = setInterval(() => {
      fontIdx = (fontIdx + 1) % ABANG_FONTS.length;
      if (isLayerAActive) {
        setLayerBFreq(fontIdx);
        setActiveLayer("b");
      } else {
        setLayerAFreq(fontIdx);
        setActiveLayer("a");
      }
      isLayerAActive = !isLayerAActive;
    }, 2600);

    return () => clearInterval(timer);
  }, [prefersReduced]);

  // Observe sections for active page dots, section reveal, and hero pause offscreen
  useEffect(() => {
    const pages = pageRefs.current;
    if (prefersReduced || !("IntersectionObserver" in window)) {
      return;
    }

    const pageObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const idx = Number(entry.target.getAttribute("data-page-index"));
          if (Number.isNaN(idx)) continue;
          setActivePage(idx);
          setRevealedSections((prev) => {
            if (prev[idx]) return prev;
            const next = [...prev];
            next[idx] = true;
            return next;
          });
          if (idx === 1) {
            setMetricsPlayed(true);
          }
        }
      },
      { threshold: 0.15 },
    );

    for (const p of pages) {
      if (p) pageObserver.observe(p);
    }

    let heroObserver: IntersectionObserver | null = null;
    if (pages[0]) {
      heroObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            setHeroInView(entry.isIntersecting);
          }
        },
        { threshold: 0.12 },
      );
      heroObserver.observe(pages[0]);
    }

    return () => {
      pageObserver.disconnect();
      heroObserver?.disconnect();
    };
  }, [prefersReduced]);

  // Smooth one-shot count-up when Page 2 is first revealed
  useEffect(() => {
    if (!metricsPlayed || prefersReduced || stats.loadFailed) {
      return;
    }

    if (metricsRafRef.current !== null) {
      cancelAnimationFrame(metricsRafRef.current);
    }

    let start: number | null = null;
    const durationMs = 1500;

    const step = (now: number) => {
      if (start === null) start = now;
      const u = Math.min(1, (now - start) / durationMs);
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * u);
      setAnimatedProgress(eased);
      if (u < 1) {
        metricsRafRef.current = requestAnimationFrame(step);
      } else {
        metricsRafRef.current = null;
      }
    };

    metricsRafRef.current = requestAnimationFrame(step);
    return () => {
      if (metricsRafRef.current !== null) {
        cancelAnimationFrame(metricsRafRef.current);
        metricsRafRef.current = null;
      }
    };
  }, [metricsPlayed, prefersReduced, stats.loadFailed]);

  const clearStepTimers = useCallback(() => {
    if (stepWrapTimerRef.current) {
      clearTimeout(stepWrapTimerRef.current);
      stepWrapTimerRef.current = null;
    }
    if (stepPanTimerRef.current) {
      clearTimeout(stepPanTimerRef.current);
      stepPanTimerRef.current = null;
    }
  }, []);

  const goToStep = useCallback((idx: number, wrapForward = false) => {
    if (stepWrapTimerRef.current) {
      clearTimeout(stepWrapTimerRef.current);
      stepWrapTimerRef.current = null;
    }

    if (wrapForward) {
      setIsTrackImmediate(false);
      setActiveStep(0);
      setTrackIndex(STEP_COUNT);
      stepWrapTimerRef.current = setTimeout(() => {
        setIsTrackImmediate(true);
        setTrackIndex(0);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => setIsTrackImmediate(false));
        });
        stepWrapTimerRef.current = null;
      }, 1020);
      return;
    }

    setIsTrackImmediate(false);
    setActiveStep(idx);
    setTrackIndex(idx);
  }, []);

  const advanceStep = useCallback(() => {
    if (activeStepRef.current >= STEP_COUNT - 1) {
      goToStep(0, true);
    } else {
      goToStep(activeStepRef.current + 1, false);
    }
  }, [goToStep]);

  // Auto-pan steps only while Section 3 is on screen and not hovered
  useEffect(() => {
    if (prefersReduced || activePage !== 2 || stepsHovered) {
      if (stepPanTimerRef.current) {
        clearTimeout(stepPanTimerRef.current);
        stepPanTimerRef.current = null;
      }
      return;
    }

    const scheduleNext = (delayMs: number) => {
      if (stepPanTimerRef.current) clearTimeout(stepPanTimerRef.current);
      stepPanTimerRef.current = setTimeout(() => {
        advanceStep();
        scheduleNext(3700);
      }, delayMs);
    };

    scheduleNext(2400);
    return () => {
      if (stepPanTimerRef.current) {
        clearTimeout(stepPanTimerRef.current);
        stepPanTimerRef.current = null;
      }
    };
  }, [activePage, advanceStep, prefersReduced, stepsHovered]);

  useEffect(() => {
    return () => clearStepTimers();
  }, [clearStepTimers]);

  const handleCardSelect = useCallback(
    (stepIdx: number, isClone: boolean) => {
      if (isClone) {
        goToStep(0, true);
      } else if (stepIdx === activeStepRef.current) {
        advanceStep();
      } else {
        goToStep(stepIdx, false);
      }
    },
    [advanceStep, goToStep],
  );

  const isSectionVisible = (idx: number) =>
    prefersReduced || revealedSections[idx];

  const progress =
    prefersReduced || stats.loadFailed || !metricsPlayed ? 1 : animatedProgress;
  const availableRoomsDisplay = stats.loadFailed
    ? "—"
    : Math.round(stats.availableRoomsCount * progress).toLocaleString("en-US");
  const openListingsDisplay = stats.loadFailed
    ? "—"
    : Math.round(stats.openListingsCount * progress).toLocaleString("en-US");
  const verifiedDisplay = `${Math.round(100 * progress)}%`;

  return (
    <div className="home-showcase">
      <a
        href="#main"
        className="focus:bg-primary focus:text-primary-foreground sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:px-4 focus:py-2"
      >
        Skip to content
      </a>

      {/* Floating Pill Topbar */}
      <div className="hs-topbar-wrap">
        <header className="hs-topbar" aria-label="Primary header">
          <a href="#top" className="hs-brand">
            <span className="hs-brand-mark" aria-hidden="true">
              <AbangersLogo className="size-full" />
            </span>
            <span>Abangers</span>
          </a>

          <div className="hs-topbar-actions">
            <Link href="/listings" className="hs-topbar-link">
              Browse rentals
            </Link>

            <ThemeToggle className="hs-icon-btn h-[34px] w-[34px] rounded-full border-[var(--hs-divider)] bg-[var(--hs-panel)] text-[var(--hs-icon-purple)] hover:border-[var(--hs-icon-purple)] hover:bg-[var(--hs-panel)] pointer-coarse:size-11" />

            <button
              type="button"
              className="hs-pill-cta"
              aria-haspopup="dialog"
              onClick={() => openAuth("login", "landlord")}
            >
              Log in
            </button>
          </div>
        </header>
      </div>

      <main id="main" tabIndex={-1}>
        <div id="top" />

        {/* Page 1: Hero + Animated Cebu Neighborhood Journey */}
        <section
          ref={(el) => {
            pageRefs.current[0] = el;
          }}
          className={cn(
            "hs-hero hs-tile-grid-bg",
            !heroInView && "is-story-paused",
          )}
          id="page-1"
          data-page-index="0"
          aria-labelledby="hero-title"
        >
          <div
            className="hs-hero-cloud hs-hero-cloud--left"
            aria-hidden="true"
          />
          <div
            className="hs-hero-cloud hs-hero-cloud--right"
            aria-hidden="true"
          />

          <div className="hs-container hs-hero-inner">
            <h1
              id="hero-title"
              className="hs-hero-title hs-hero-anim hs-hero-anim--1"
            >
              Find the right place to
              <br />
              <span className="hs-abang-stage">
                <em
                  className={cn(
                    "hs-abang-layer",
                    activeLayer === "a" && "is-visible",
                  )}
                  style={ABANG_FONTS[layerAFreq]}
                  aria-hidden={activeLayer !== "a"}
                >
                  abang.
                </em>
                <em
                  className={cn(
                    "hs-abang-layer",
                    activeLayer === "b" && "is-visible",
                  )}
                  style={ABANG_FONTS[layerBFreq]}
                  aria-hidden={activeLayer !== "b"}
                >
                  abang.
                </em>
              </span>
            </h1>

            <p className="hs-hero-subtitle hs-hero-anim hs-hero-anim--2">
              Discover the perfect boarding house or manage your rental
              properties seamlessly.
            </p>

            <div className="hs-actions hs-hero-anim hs-hero-anim--3">
              <Link href="/listings" className="hs-btn hs-btn-primary-lime">
                I&apos;m looking for a place to rent
              </Link>

              <button
                type="button"
                className="hs-btn hs-btn-secondary-panel"
                aria-haspopup="dialog"
                onClick={() => openAuth("signup", "landlord")}
              >
                I want to post my rental property
              </button>
            </div>
          </div>

          <div className="hs-glass-tile hs-glass-tile--1" aria-hidden="true" />
          <div className="hs-glass-tile hs-glass-tile--2" aria-hidden="true" />
          <div className="hs-glass-tile hs-glass-tile--3" aria-hidden="true" />
          <div className="hs-glass-tile hs-glass-tile--4" aria-hidden="true" />

          {/* Animated Neighborhood Journey Scenery */}
          <div className="hs-hero-scenery" aria-hidden="true">
            <svg viewBox="0 0 1440 230" preserveAspectRatio="xMidYMax slice">
              <defs>
                <linearGradient
                  id="hs-headlight-cone"
                  x1="0%"
                  y1="50%"
                  x2="100%"
                  y2="50%"
                >
                  <stop offset="0%" stopColor="#DDF398" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#DDF398" stopOpacity="0" />
                </linearGradient>
                <radialGradient id="hs-ideal-aura" cx="50%" cy="55%" r="55%">
                  <stop offset="0%" stopColor="#DDF398" stopOpacity="0.42" />
                  <stop offset="100%" stopColor="#DDF398" stopOpacity="0" />
                </radialGradient>
              </defs>

              <g className="hs-story-anim hs-story-parallax">
                <path
                  d="M-60,168 Q180,96 440,142 T940,118 T1360,148 L1520,140 L1520,230 L-60,230 Z"
                  fill="var(--hs-scenery-hill-back)"
                  opacity="0.34"
                />
                <path
                  d="M-40,174 Q290,124 620,158 T1180,136 L1510,160 L1510,230 L-40,230 Z"
                  fill="var(--hs-scenery-hill-mid)"
                  opacity="0.22"
                />
              </g>

              <g className="hs-neighborhood-street">
                <g transform="translate(88, 114)">
                  <rect
                    x="0"
                    y="14"
                    width="76"
                    height="42"
                    rx="6"
                    fill="var(--hs-house-wall)"
                    stroke="var(--hs-divider)"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M-4,16 L38,-2 L80,16 Z"
                    fill="var(--hs-house-roof)"
                  />
                  <rect
                    className="hs-skyline-win"
                    x="14"
                    y="24"
                    width="12"
                    height="14"
                    rx="2"
                    fill="var(--hs-lime)"
                  />
                  <rect
                    className="hs-skyline-win hs-skyline-win--alt"
                    x="50"
                    y="24"
                    width="12"
                    height="14"
                    rx="2"
                    fill="var(--hs-lime)"
                  />
                  <rect
                    x="33"
                    y="32"
                    width="12"
                    height="24"
                    rx="2"
                    fill="var(--hs-plum)"
                    opacity="0.72"
                  />
                </g>

                <g transform="translate(274, 98)">
                  <rect
                    x="0"
                    y="16"
                    width="98"
                    height="56"
                    rx="7"
                    fill="var(--hs-house-wall)"
                    stroke="var(--hs-divider)"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M-5,18 L49,-4 L103,18 Z"
                    fill="var(--hs-house-roof)"
                  />
                  <rect
                    className="hs-skyline-win"
                    x="16"
                    y="26"
                    width="14"
                    height="14"
                    rx="2.5"
                    fill="var(--hs-lime)"
                  />
                  <rect
                    className="hs-skyline-win hs-skyline-win--alt"
                    x="42"
                    y="26"
                    width="14"
                    height="14"
                    rx="2.5"
                    fill="var(--hs-lime)"
                  />
                  <rect
                    className="hs-skyline-win"
                    x="68"
                    y="26"
                    width="14"
                    height="14"
                    rx="2.5"
                    fill="var(--hs-lime)"
                  />
                  <rect
                    x="42"
                    y="48"
                    width="14"
                    height="24"
                    rx="2"
                    fill="var(--hs-plum)"
                    opacity="0.75"
                  />
                </g>

                {/* Property 1 */}
                <g transform="translate(486, 104)">
                  <rect
                    className="hs-story-anim hs-story-house-hi--1"
                    x="-5"
                    y="-4"
                    width="106"
                    height="74"
                    rx="12"
                    fill="rgba(221, 243, 152, 0.14)"
                    stroke="var(--hs-icon-purple)"
                    strokeWidth="2"
                    opacity="0"
                  />
                  <rect
                    x="0"
                    y="16"
                    width="96"
                    height="50"
                    rx="6"
                    fill="var(--hs-house-wall)"
                    stroke="var(--hs-divider)"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M-4,18 L48,-2 L100,18 Z"
                    fill="var(--hs-house-roof)"
                  />
                  <rect
                    x="14"
                    y="24"
                    width="14"
                    height="13"
                    rx="2.5"
                    fill="var(--hs-lime)"
                    opacity="0.88"
                  />
                  <rect
                    x="68"
                    y="24"
                    width="14"
                    height="13"
                    rx="2.5"
                    fill="var(--hs-lime)"
                    opacity="0.72"
                  />
                  <rect
                    x="41"
                    y="42"
                    width="14"
                    height="24"
                    rx="2"
                    fill="var(--hs-plum)"
                    opacity="0.78"
                  />
                  <rect
                    x="28"
                    y="38"
                    width="40"
                    height="4"
                    rx="2"
                    fill="var(--hs-icon-purple)"
                    opacity="0.55"
                  />
                  <g
                    className="hs-story-anim hs-story-qm hs-story-qm--h1"
                    opacity="0"
                  >
                    <circle
                      cx="48"
                      cy="-16"
                      r="10"
                      fill="var(--hs-panel)"
                      stroke="var(--hs-icon-purple)"
                      strokeWidth="1.4"
                    />
                    <text
                      x="48"
                      y="-12"
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="800"
                      fill="var(--hs-icon-purple)"
                    >
                      ?
                    </text>
                  </g>
                </g>

                {/* Property 2 */}
                <g transform="translate(630, 108)">
                  <rect
                    className="hs-story-anim hs-story-house-hi--2"
                    x="-5"
                    y="-4"
                    width="110"
                    height="70"
                    rx="12"
                    fill="rgba(221, 243, 152, 0.14)"
                    stroke="var(--hs-icon-purple)"
                    strokeWidth="2"
                    opacity="0"
                  />
                  <rect
                    x="0"
                    y="14"
                    width="100"
                    height="48"
                    rx="6"
                    fill="var(--hs-house-wall)"
                    stroke="var(--hs-divider)"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M-4,16 L26,-2 L52,16 L76,-2 L104,16 Z"
                    fill="var(--hs-house-roof)"
                  />
                  <rect
                    x="16"
                    y="24"
                    width="14"
                    height="13"
                    rx="2.5"
                    fill="var(--hs-lime)"
                    opacity="0.78"
                  />
                  <rect
                    x="70"
                    y="24"
                    width="14"
                    height="13"
                    rx="2.5"
                    fill="var(--hs-lime)"
                    opacity="0.88"
                  />
                  <rect
                    x="43"
                    y="38"
                    width="14"
                    height="24"
                    rx="2"
                    fill="var(--hs-plum)"
                    opacity="0.78"
                  />
                  <g
                    className="hs-story-anim hs-story-qm hs-story-qm--h2"
                    opacity="0"
                  >
                    <circle
                      cx="50"
                      cy="-15"
                      r="9.5"
                      fill="var(--hs-panel)"
                      stroke="var(--hs-icon-purple)"
                      strokeWidth="1.4"
                    />
                    <text
                      x="50"
                      y="-11"
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight="800"
                      fill="var(--hs-icon-purple)"
                    >
                      ?
                    </text>
                  </g>
                </g>

                {/* Ideal Boarding House */}
                <g transform="translate(814, 84)">
                  <g className="hs-story-anim hs-story-ideal-glow" opacity="0">
                    <ellipse
                      cx="62"
                      cy="52"
                      rx="76"
                      ry="54"
                      fill="url(#hs-ideal-aura)"
                    />
                    <rect
                      x="-5"
                      y="11"
                      width="134"
                      height="79"
                      rx="14"
                      fill="none"
                      stroke="var(--hs-lime)"
                      strokeWidth="2.6"
                    />
                  </g>

                  <rect
                    x="4"
                    y="22"
                    width="116"
                    height="64"
                    rx="8"
                    fill="var(--hs-panel)"
                    stroke="var(--hs-divider)"
                    strokeWidth="1.4"
                  />
                  <path d="M-4,25 L62,-3 L128,25 Z" fill="var(--hs-plum)" />
                  <path
                    d="M12,24 L62,4 L112,24"
                    fill="none"
                    stroke="var(--hs-lime)"
                    strokeWidth="2"
                    opacity="0.7"
                  />
                  <rect
                    className="hs-skyline-win"
                    x="18"
                    y="34"
                    width="18"
                    height="16"
                    rx="3"
                    fill="var(--hs-lime)"
                    stroke="var(--hs-lime-ink)"
                    strokeOpacity="0.2"
                    strokeWidth="1"
                  />
                  <rect
                    className="hs-skyline-win hs-skyline-win--alt"
                    x="88"
                    y="34"
                    width="18"
                    height="16"
                    rx="3"
                    fill="var(--hs-lime)"
                    stroke="var(--hs-lime-ink)"
                    strokeOpacity="0.2"
                    strokeWidth="1"
                  />
                  <rect
                    className="hs-story-anim hs-story-home-warm"
                    x="52"
                    y="27"
                    width="20"
                    height="13"
                    rx="3"
                    fill="var(--hs-lime)"
                    opacity="0.45"
                  />
                  <path
                    d="M38,44 L86,44 L90,50 L34,50 Z"
                    fill="var(--hs-icon-purple)"
                  />
                  <rect
                    x="52"
                    y="50"
                    width="20"
                    height="36"
                    rx="2.5"
                    fill="#201A2A"
                  />
                  <rect
                    className="hs-story-anim hs-story-door-glow"
                    x="53"
                    y="51"
                    width="18"
                    height="35"
                    rx="2"
                    fill="var(--hs-lime)"
                    opacity="0"
                  />
                  <g className="hs-story-anim hs-story-house-door">
                    <rect
                      x="52"
                      y="50"
                      width="20"
                      height="36"
                      rx="2.5"
                      fill="var(--hs-plum)"
                    />
                    <circle cx="68" cy="68" r="1.7" fill="var(--hs-lime)" />
                  </g>
                  <rect
                    x="46"
                    y="84"
                    width="32"
                    height="4"
                    rx="1.5"
                    fill="var(--hs-divider)"
                  />
                  <rect
                    x="20"
                    y="74"
                    width="10"
                    height="12"
                    rx="2"
                    fill="var(--hs-icon-purple)"
                    opacity="0.82"
                  />
                  <circle cx="25" cy="71" r="6" fill="var(--hs-tree-leaf)" />

                  <path
                    className="hs-story-anim hs-story-sparkle--1"
                    d="M132,12 L134.5,19 L141.5,21.5 L134.5,24 L132,31 L129.5,24 L122.5,21.5 L129.5,19 Z"
                    fill="var(--hs-lime)"
                    stroke="var(--hs-lime-ink)"
                    strokeWidth="0.7"
                    opacity="0"
                  />
                  <path
                    className="hs-story-anim hs-story-sparkle--2"
                    d="M-8,28 L-6,33.5 L-0.5,35.5 L-6,37.5 L-8,43 L-10,37.5 L-15.5,35.5 L-10,33.5 Z"
                    fill="var(--hs-lime)"
                    stroke="var(--hs-lime-ink)"
                    strokeWidth="0.7"
                    opacity="0"
                  />

                  <g className="hs-story-anim hs-story-pin" opacity="0">
                    <path
                      d="M62,-42 C53,-42 46,-35 46,-26 C46,-14 62,-4 62,-4 C62,-4 78,-14 78,-26 C78,-35 71,-42 62,-42 Z"
                      fill="var(--hs-lime)"
                      stroke="var(--hs-lime-ink)"
                      strokeWidth="1.6"
                    />
                    <circle cx="62" cy="-26" r="5.5" fill="var(--hs-plum)" />
                  </g>

                  <g className="hs-story-anim hs-story-found-pill" opacity="0">
                    <rect
                      x="82"
                      y="-38"
                      width="72"
                      height="22"
                      rx="11"
                      fill="var(--hs-lime)"
                      stroke="var(--hs-lime-ink)"
                      strokeOpacity="0.28"
                      strokeWidth="1.1"
                    />
                    <circle cx="93" cy="-27" r="6" fill="var(--hs-lime-ink)" />
                    <path
                      d="M90.3,-27 L92.3,-25 L95.8,-29"
                      fill="none"
                      stroke="var(--hs-lime)"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <text
                      x="103"
                      y="-23.5"
                      fontSize="9.5"
                      fontWeight="700"
                      fill="var(--hs-lime-ink)"
                    >
                      Found it!
                    </text>
                  </g>
                </g>

                <g transform="translate(1056, 104)">
                  <rect
                    x="0"
                    y="16"
                    width="96"
                    height="50"
                    rx="6"
                    fill="var(--hs-house-wall)"
                    stroke="var(--hs-divider)"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M-4,18 L48,-2 L100,18 Z"
                    fill="var(--hs-house-roof)"
                  />
                  <rect
                    className="hs-skyline-win"
                    x="16"
                    y="26"
                    width="13"
                    height="14"
                    rx="2"
                    fill="var(--hs-lime)"
                  />
                  <rect
                    className="hs-skyline-win hs-skyline-win--alt"
                    x="67"
                    y="26"
                    width="13"
                    height="14"
                    rx="2"
                    fill="var(--hs-lime)"
                  />
                  <rect
                    x="42"
                    y="42"
                    width="12"
                    height="24"
                    rx="2"
                    fill="var(--hs-plum)"
                    opacity="0.72"
                  />
                </g>

                <g transform="translate(1264, 114)">
                  <rect
                    x="0"
                    y="14"
                    width="82"
                    height="42"
                    rx="6"
                    fill="var(--hs-house-wall)"
                    stroke="var(--hs-divider)"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M-4,16 L41,-2 L86,16 Z"
                    fill="var(--hs-house-roof)"
                  />
                  <rect
                    className="hs-skyline-win"
                    x="14"
                    y="24"
                    width="12"
                    height="13"
                    rx="2"
                    fill="var(--hs-lime)"
                  />
                  <rect
                    x="36"
                    y="34"
                    width="12"
                    height="22"
                    rx="2"
                    fill="var(--hs-plum)"
                    opacity="0.72"
                  />
                </g>

                <g fill="var(--hs-tree-leaf)" opacity="0.88">
                  <circle cx="52" cy="144" r="18" />
                  <circle cx="228" cy="146" r="20" />
                  <circle cx="426" cy="144" r="18" />
                  <circle cx="606" cy="148" r="16" />
                  <circle cx="786" cy="148" r="16" />
                  <circle cx="998" cy="146" r="19" />
                  <circle cx="1202" cy="146" r="20" />
                  <circle cx="1394" cy="144" r="18" />
                </g>
                <g
                  stroke="var(--hs-plum)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  opacity="0.65"
                >
                  <line x1="52" y1="158" x2="52" y2="170" />
                  <line x1="228" y1="158" x2="228" y2="170" />
                  <line x1="426" y1="158" x2="426" y2="170" />
                  <line x1="606" y1="159" x2="606" y2="170" />
                  <line x1="786" y1="159" x2="786" y2="170" />
                  <line x1="998" y1="158" x2="998" y2="170" />
                  <line x1="1202" y1="158" x2="1202" y2="170" />
                </g>

                <g
                  stroke="var(--hs-divider)"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  opacity="0.85"
                >
                  <line x1="466" y1="164" x2="486" y2="164" />
                  <line x1="584" y1="164" x2="626" y2="164" />
                  <line x1="732" y1="164" x2="770" y2="164" />
                  <line x1="944" y1="164" x2="982" y2="164" />
                </g>

                <g>
                  <g transform="translate(190, 122)">
                    <rect
                      x="0"
                      y="0"
                      width="3"
                      height="48"
                      rx="1.5"
                      fill="var(--hs-plum)"
                      opacity="0.7"
                    />
                    <circle
                      cx="1.5"
                      cy="0"
                      r="6"
                      fill="var(--hs-lime)"
                      opacity="0.28"
                    />
                    <circle cx="1.5" cy="0" r="3" fill="var(--hs-lime)" />
                  </g>
                  <g transform="translate(456, 122)">
                    <rect
                      x="0"
                      y="0"
                      width="3"
                      height="48"
                      rx="1.5"
                      fill="var(--hs-plum)"
                      opacity="0.7"
                    />
                    <circle
                      cx="1.5"
                      cy="0"
                      r="6"
                      fill="var(--hs-lime)"
                      opacity="0.28"
                    />
                    <circle cx="1.5" cy="0" r="3" fill="var(--hs-lime)" />
                  </g>
                  <g transform="translate(760, 122)">
                    <rect
                      x="0"
                      y="0"
                      width="3"
                      height="48"
                      rx="1.5"
                      fill="var(--hs-plum)"
                      opacity="0.7"
                    />
                    <circle
                      cx="1.5"
                      cy="0"
                      r="6"
                      fill="var(--hs-lime)"
                      opacity="0.32"
                    />
                    <circle cx="1.5" cy="0" r="3" fill="var(--hs-lime)" />
                  </g>
                  <g transform="translate(1024, 122)">
                    <rect
                      x="0"
                      y="0"
                      width="3"
                      height="48"
                      rx="1.5"
                      fill="var(--hs-plum)"
                      opacity="0.7"
                    />
                    <circle
                      cx="1.5"
                      cy="0"
                      r="6"
                      fill="var(--hs-lime)"
                      opacity="0.28"
                    />
                    <circle cx="1.5" cy="0" r="3" fill="var(--hs-lime)" />
                  </g>
                </g>
              </g>

              <rect
                x="0"
                y="170"
                width="1440"
                height="13"
                fill="var(--hs-sidewalk-fill)"
              />
              <line
                x1="0"
                y1="182.5"
                x2="1440"
                y2="182.5"
                stroke="var(--hs-divider)"
                strokeWidth="1.2"
              />
              <rect
                x="0"
                y="183"
                width="1440"
                height="29"
                fill="var(--hs-road-fill)"
              />
              <line
                x1="0"
                y1="197.5"
                x2="1440"
                y2="197.5"
                stroke="var(--hs-road-stripe)"
                strokeWidth="2"
                strokeDasharray="22 18"
              />
              <rect
                x="0"
                y="212"
                width="1440"
                height="18"
                fill="var(--hs-scenery-hill-front)"
                opacity="0.92"
              />

              <g className="hs-story-anim hs-story-vehicle">
                <ellipse
                  cx="46"
                  cy="193"
                  rx="44"
                  ry="4.5"
                  fill="#140F1E"
                  opacity="0.26"
                />

                <g className="hs-story-anim hs-story-car-roll">
                  <polygon
                    className="hs-story-anim hs-story-headlight"
                    points="88,169 138,159 138,185 88,177"
                    fill="url(#hs-headlight-cone)"
                  />

                  <rect
                    x="28"
                    y="139"
                    width="28"
                    height="3"
                    rx="1.5"
                    fill="var(--hs-plum)"
                    opacity="0.75"
                  />
                  <rect
                    x="33"
                    y="134"
                    width="16"
                    height="6"
                    rx="2.5"
                    fill="var(--hs-icon-purple)"
                    opacity="0.88"
                  />

                  <path
                    d="M6,162 C6,154 11,150 18,149 L26,139 C30,136 52,136 58,140 L70,151 L83,153 C89,154 92,158 92,165 L92,177 C92,180 89,182 85,182 L11,182 C7,182 5,179 5,175 Z"
                    fill="var(--hs-car-body)"
                    stroke="var(--hs-car-trim)"
                    strokeWidth="1.6"
                  />

                  <path
                    d="M9,167 L88,167 L88,175 L9,175 Z"
                    fill="var(--hs-lime)"
                  />
                  <rect
                    x="26"
                    y="143"
                    width="32"
                    height="18"
                    rx="5"
                    fill="#322748"
                    opacity="0.86"
                  />

                  <g className="hs-story-anim hs-story-driver-inside">
                    <path
                      d="M35,161 C35,155 49,155 49,161 Z"
                      fill="var(--hs-lime)"
                    />
                    <g className="hs-story-anim hs-story-driver-head">
                      <circle cx="42" cy="151" r="5.5" fill="#F2C8A2" />
                      <path
                        d="M36.5,150 C36.5,145.5 46.5,145 47.5,149.5 C44,148 39,148.5 36.5,150 Z"
                        fill="var(--hs-plum)"
                      />
                      <circle
                        cx="44.2"
                        cy="151"
                        r="0.8"
                        fill="var(--hs-plum)"
                      />
                      <circle
                        cx="46.2"
                        cy="151"
                        r="0.8"
                        fill="var(--hs-plum)"
                      />
                    </g>
                  </g>

                  <polygon
                    points="29,144 43,144 36,160 28,160"
                    fill="#FFFFFF"
                    opacity="0.18"
                  />

                  <g className="hs-story-anim hs-story-car-door">
                    <rect
                      x="38"
                      y="159"
                      width="22"
                      height="19"
                      rx="3"
                      fill="var(--hs-car-body)"
                      stroke="var(--hs-car-trim)"
                      strokeWidth="1.2"
                      opacity="0.92"
                    />
                    <rect
                      x="39"
                      y="167"
                      width="20"
                      height="7"
                      fill="var(--hs-lime)"
                    />
                    <rect
                      x="42"
                      y="162.5"
                      width="5"
                      height="1.8"
                      rx="0.9"
                      fill="var(--hs-car-trim)"
                    />
                  </g>

                  <circle
                    cx="88"
                    cy="166"
                    r="3"
                    fill="var(--hs-lime)"
                    stroke="var(--hs-car-trim)"
                    strokeWidth="0.9"
                  />
                  <rect
                    x="5"
                    y="164"
                    width="4"
                    height="6"
                    rx="1.5"
                    fill="#E97E6B"
                  />
                </g>

                <g className="hs-story-anim hs-story-wheel">
                  <circle cx="22" cy="182" r="10.2" fill="var(--hs-car-trim)" />
                  <circle cx="22" cy="182" r="5.2" fill="var(--hs-lime)" />
                  <line
                    x1="22"
                    y1="177"
                    x2="22"
                    y2="187"
                    stroke="var(--hs-car-trim)"
                    strokeWidth="1.4"
                  />
                  <line
                    x1="17"
                    y1="182"
                    x2="27"
                    y2="182"
                    stroke="var(--hs-car-trim)"
                    strokeWidth="1.4"
                  />
                </g>
                <g className="hs-story-anim hs-story-wheel">
                  <circle cx="71" cy="182" r="10.2" fill="var(--hs-car-trim)" />
                  <circle cx="71" cy="182" r="5.2" fill="var(--hs-lime)" />
                  <line
                    x1="71"
                    y1="177"
                    x2="71"
                    y2="187"
                    stroke="var(--hs-car-trim)"
                    strokeWidth="1.4"
                  />
                  <line
                    x1="66"
                    y1="182"
                    x2="76"
                    y2="182"
                    stroke="var(--hs-car-trim)"
                    strokeWidth="1.4"
                  />
                </g>

                <g
                  className="hs-story-anim hs-story-renter-outside"
                  opacity="0"
                >
                  <g className="hs-story-anim hs-story-walker-leg-l">
                    <rect
                      x="53"
                      y="165"
                      width="4"
                      height="12"
                      rx="1.8"
                      fill="var(--hs-plum)"
                    />
                    <ellipse
                      cx="55"
                      cy="177"
                      rx="3"
                      ry="1.6"
                      fill="var(--hs-car-trim)"
                    />
                  </g>
                  <g className="hs-story-anim hs-story-walker-leg-r">
                    <rect
                      x="59"
                      y="165"
                      width="4"
                      height="12"
                      rx="1.8"
                      fill="var(--hs-plum)"
                    />
                    <ellipse
                      cx="62"
                      cy="177"
                      rx="3"
                      ry="1.6"
                      fill="var(--hs-car-trim)"
                    />
                  </g>

                  <rect
                    x="50"
                    y="152"
                    width="3.8"
                    height="11"
                    rx="1.9"
                    fill="#E8B890"
                  />

                  <rect
                    x="52"
                    y="149"
                    width="12"
                    height="17"
                    rx="5"
                    fill="var(--hs-lime)"
                    stroke="var(--hs-lime-ink)"
                    strokeWidth="1.2"
                  />

                  <g className="hs-story-anim hs-story-walker-arm">
                    <rect
                      x="61.5"
                      y="150"
                      width="4"
                      height="12"
                      rx="2"
                      fill="var(--hs-lime)"
                      stroke="var(--hs-lime-ink)"
                      strokeWidth="1.1"
                    />
                    <circle cx="63.5" cy="163" r="2.3" fill="#F2C8A2" />
                    <rect
                      x="62"
                      y="164"
                      width="2"
                      height="2.8"
                      rx="1"
                      fill="#F2C8A2"
                    />
                  </g>

                  <g className="hs-story-anim hs-story-walker-head">
                    <circle
                      cx="58"
                      cy="141"
                      r="6.5"
                      fill="#F2C8A2"
                      stroke="var(--hs-car-trim)"
                      strokeWidth="1"
                    />
                    <path
                      d="M51.5,140 C51.5,134 63.5,133.5 64.5,139.5 C60.5,137.5 54.5,138 51.5,140 Z"
                      fill="var(--hs-plum)"
                    />
                    <circle
                      cx="60.5"
                      cy="140.5"
                      r="0.9"
                      fill="var(--hs-plum)"
                    />
                    <circle cx="63" cy="140.5" r="0.9" fill="var(--hs-plum)" />
                    <path
                      d="M58.5,143.5 Q61,146 63.5,143.3"
                      fill="none"
                      stroke="var(--hs-plum)"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                    />
                  </g>
                </g>

                <path
                  className="hs-story-anim hs-story-walker-sparkle"
                  d="M89,126 L90.8,131 L95.8,132.8 L90.8,134.6 L89,139.6 L87.2,134.6 L82.2,132.8 L87.2,131 Z"
                  fill="var(--hs-lime)"
                  stroke="var(--hs-lime-ink)"
                  strokeWidth="0.7"
                  opacity="0"
                />

                <g className="hs-story-qm-wrap">
                  <g
                    className="hs-story-anim hs-story-qm hs-story-qm--1"
                    opacity="0"
                  >
                    <circle
                      cx="42"
                      cy="120"
                      r="10.5"
                      fill="var(--hs-panel)"
                      stroke="var(--hs-icon-purple)"
                      strokeWidth="1.5"
                    />
                    <text
                      x="42"
                      y="124"
                      textAnchor="middle"
                      fontSize="12.5"
                      fontWeight="800"
                      fill="var(--hs-icon-purple)"
                    >
                      ?
                    </text>
                  </g>
                  <g
                    className="hs-story-anim hs-story-qm hs-story-qm--2"
                    opacity="0"
                  >
                    <circle
                      cx="61"
                      cy="116"
                      r="9"
                      fill="var(--hs-lime)"
                      stroke="var(--hs-lime-ink)"
                      strokeOpacity="0.25"
                      strokeWidth="1.2"
                    />
                    <text
                      x="61"
                      y="119.8"
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="800"
                      fill="var(--hs-lime-ink)"
                    >
                      ?
                    </text>
                  </g>
                  <g
                    className="hs-story-anim hs-story-qm hs-story-qm--3"
                    opacity="0"
                  >
                    <circle
                      cx="29"
                      cy="117"
                      r="9.5"
                      fill="var(--hs-panel)"
                      stroke="var(--hs-icon-purple)"
                      strokeWidth="1.4"
                    />
                    <text
                      x="29"
                      y="121"
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight="800"
                      fill="var(--hs-icon-purple)"
                    >
                      ?
                    </text>
                  </g>
                </g>
              </g>
            </svg>
          </div>
        </section>

        {/* Page 2: Ticket-Notched Lime Stat Cards */}
        <section
          ref={(el) => {
            pageRefs.current[1] = el;
          }}
          className="hs-section hs-tile-grid-bg"
          id="page-2"
          data-page-index="1"
          aria-labelledby="metrics-title"
        >
          <div className="hs-container">
            <div
              className={cn(
                "hs-section-header hs-reveal-up",
                isSectionVisible(1) && "is-visible",
              )}
            >
              <span className="hs-eyebrow">
                Built for Cebu renters &amp; landlords
              </span>
              <h2 id="metrics-title" className="hs-section-title">
                Clear pricing, real room counts, and verified hosts.
              </h2>
            </div>

            <div className="hs-metrics-row">
              <article className="hs-metric-card hs-metric-card--1">
                <span className="hs-metric-label">Available Rooms</span>
                <div>
                  <div className="hs-metric-value hs-tabular">
                    {availableRoomsDisplay}
                  </div>
                  <div className="hs-metric-sub">
                    Across Cebu City &amp; Mandaue
                  </div>
                </div>
              </article>

              <article className="hs-metric-card hs-metric-card--2">
                <span className="hs-metric-label">Open Listings</span>
                <div>
                  <div className="hs-metric-value hs-tabular">
                    {openListingsDisplay}
                  </div>
                  <div className="hs-metric-sub">
                    Ready for visits &amp; booking
                  </div>
                </div>
              </article>

              <article className="hs-metric-card hs-metric-card--3">
                <span className="hs-metric-label">Verified Landlords</span>
                <div>
                  <div className="hs-metric-value hs-tabular">
                    {verifiedDisplay}
                  </div>
                  <div className="hs-metric-sub">ID &amp; selfie reviewed</div>
                </div>
              </article>
            </div>

            <div
              className={cn(
                "hs-area-strip hs-reveal-up",
                isSectionVisible(1) && "is-visible",
              )}
              style={{ "--hs-delay": "180ms" } as CSSProperties}
              aria-label="Popular Cebu locations"
            >
              {CEBU_AREAS.map((area) => (
                <Link
                  key={area.label}
                  href={`/listings?q=${encodeURIComponent(area.query)}`}
                  className="hs-area-chip"
                >
                  <MapPin aria-hidden="true" className="size-3.5" />
                  {area.label}
                </Link>
              ))}
            </div>

            {previewListings.length > 0 && (
              <div className="hs-preview-band" aria-label="Open Cebu listings">
                <div className="hs-preview-header">
                  <h3 className="hs-preview-heading">Open rooms right now</h3>
                  <Link href="/listings" className="hs-preview-all">
                    See all listings
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                  </Link>
                </div>

                <div className="hs-preview-grid">
                  {previewListings.map((listing) => {
                    const photo =
                      listing.cover_image || listing.images?.[0] || null;
                    const location = [listing.address, listing.city]
                      .filter(Boolean)
                      .join(", ");
                    const roomsLabel =
                      listing.available_rooms === 1
                        ? "1 room left"
                        : `${listing.available_rooms} rooms left`;

                    return (
                      <Link
                        key={listing.id}
                        href={`/listings/${listing.id}`}
                        className="hs-preview-card"
                      >
                        <div className="hs-preview-media">
                          {photo ? (
                            <Image
                              src={photo}
                              alt=""
                              fill
                              unoptimized
                              className="object-cover"
                            />
                          ) : (
                            <div className="hs-preview-placeholder">
                              <Building2
                                aria-hidden="true"
                                className="size-7"
                                strokeWidth={1.5}
                              />
                            </div>
                          )}
                        </div>
                        <div className="hs-preview-body">
                          <div className="hs-preview-meta">
                            <span>{listing.property_type}</span>
                            <span className="hs-preview-rooms">
                              {roomsLabel}
                            </span>
                          </div>
                          <p className="hs-preview-title">{listing.title}</p>
                          {location && (
                            <p className="hs-preview-location">{location}</p>
                          )}
                          <p className="hs-preview-price hs-tabular">
                            ₱{listing.monthly_rent.toLocaleString("en-PH")}
                            <span> / month</span>
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Page 3: Simple 01-02-03 Steps */}
        <section
          ref={(el) => {
            pageRefs.current[2] = el;
          }}
          className="hs-section"
          id="page-3"
          data-page-index="2"
          aria-labelledby="steps-title"
        >
          <div
            className="hs-container"
            onMouseEnter={() => setStepsHovered(true)}
            onMouseLeave={() => setStepsHovered(false)}
          >
            <div
              className={cn(
                "hs-section-header hs-reveal-up",
                isSectionVisible(2) && "is-visible",
              )}
            >
              <span className="hs-eyebrow">How it works</span>
              <h2 id="steps-title" className="hs-section-title">
                From search to move-in in three simple steps.
              </h2>
            </div>

            <div className="hs-steps-showcase">
              <div
                className={cn(
                  "hs-steps-grid hs-reveal-up",
                  isSectionVisible(2) && "is-visible",
                )}
                style={{ "--hs-delay": "80ms" } as CSSProperties}
              >
                <div
                  className={cn(
                    "hs-steps-track",
                    isTrackImmediate && "is-immediate",
                  )}
                  style={
                    { "--hs-step-index": String(trackIndex) } as CSSProperties
                  }
                >
                  {HOW_IT_WORKS_STEPS.map((step, idx) => {
                    const isCardActive =
                      trackIndex === STEP_COUNT ? false : activeStep === idx;
                    return (
                      <div
                        key={step.number}
                        role="button"
                        tabIndex={0}
                        aria-pressed={isCardActive}
                        data-step={idx}
                        className={cn(
                          "hs-step-item",
                          isCardActive && "is-active",
                        )}
                        onClick={() => handleCardSelect(idx, false)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleCardSelect(idx, false);
                          }
                        }}
                      >
                        <div className="hs-step-inner">
                          <span className="hs-step-num hs-tabular">
                            {step.number}
                          </span>
                          <div className="hs-step-body">
                            <h3 className="hs-step-title">{step.title}</h3>
                            <p className="hs-step-desc">{step.description}</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  <div
                    data-step="0"
                    data-step-clone="true"
                    aria-hidden="true"
                    className={cn(
                      "hs-step-item",
                      trackIndex === STEP_COUNT && "is-active",
                    )}
                    onClick={() => handleCardSelect(0, true)}
                  >
                    <div className="hs-step-inner">
                      <span className="hs-step-num hs-tabular">
                        {HOW_IT_WORKS_STEPS[0].number}
                      </span>
                      <div className="hs-step-body">
                        <h3 className="hs-step-title">
                          {HOW_IT_WORKS_STEPS[0].title}
                        </h3>
                        <p className="hs-step-desc">
                          {HOW_IT_WORKS_STEPS[0].description}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Page 4: Bottom Glass CTA + Lime Footer */}
        <div
          ref={(el) => {
            pageRefs.current[3] = el;
          }}
          className="hs-page-end"
          id="page-4"
          data-page-index="3"
        >
          <section
            className="hs-cta-band hs-tile-grid-bg"
            aria-labelledby="cta-title"
          >
            <div className="hs-cta-scenery" aria-hidden="true">
              <svg viewBox="0 0 1440 130" preserveAspectRatio="none">
                <path
                  d="M0,104 L68,104 L68,68 L108,48 L148,68 L148,96 L220,96 L220,58 L286,58 L286,102 Q580,82 920,104 L1120,104 L1120,62 L1182,62 L1182,92 L1224,92 L1224,52 L1272,34 L1320,52 L1320,98 L1440,94 L1440,130 L0,130 Z"
                  fill="var(--hs-scenery-hill-front)"
                  opacity="0.6"
                />
              </svg>
            </div>
            <div
              className={cn(
                "hs-cta-card hs-reveal-up",
                isSectionVisible(3) && "is-visible",
              )}
            >
              <span className="hs-eyebrow">Start today</span>
              <h2 id="cta-title">
                Ready to find your room or list a property?
              </h2>
              <p>
                Browse open listings right away, or create an account to
                schedule visits and post rooms.
              </p>
              <div className="hs-cta-btn-row">
                <Link href="/listings" className="hs-btn hs-btn-plum">
                  Browse Listings
                </Link>
                <button
                  type="button"
                  className="hs-btn hs-btn-primary-lime"
                  aria-haspopup="dialog"
                  onClick={() => openAuth("signup", "landlord")}
                >
                  Post a Property
                </button>
              </div>
            </div>
          </section>

          <footer className="hs-footer">
            <div className="hs-container hs-footer-inner">
              <a
                href="#top"
                className="hs-brand"
                style={{ color: "var(--hs-lime-ink)" }}
              >
                <span
                  className="hs-brand-mark"
                  style={{
                    backgroundColor: "var(--hs-lime-ink)",
                    borderColor: "transparent",
                  }}
                  aria-hidden="true"
                >
                  <AbangersLogo className="size-full" />
                </span>
                <span>Abangers</span>
              </a>

              <nav className="hs-footer-links" aria-label="Footer navigation">
                <Link href="/listings">Find a Place</Link>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => openAuth("signup", "landlord")}
                >
                  Post Property
                </button>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => openAuth("login", "landlord")}
                >
                  Log in
                </button>
              </nav>

              <span className="hs-footer-copy">&copy; 2026 Abangers</span>
            </div>
          </footer>
        </div>
      </main>

      {/* Floating 4-Dot Page Indicator */}
      <nav className="hs-page-dots" aria-label="Page sections">
        {PAGE_LABELS.map((label, idx) => (
          <button
            key={label}
            type="button"
            className={cn("hs-page-dot", activePage === idx && "is-active")}
            aria-label={label}
            aria-current={activePage === idx ? "step" : undefined}
            onClick={() => smoothScrollToPage(idx)}
          />
        ))}
      </nav>

      {authModal.open && (
        <LandlordAuthModal
          isOpen={authModal.open}
          onClose={closeAuth}
          initialMode={authModal.mode}
          initialRole={authModal.role}
        />
      )}
    </div>
  );
}
