"use client";

import React, { useEffect, useState } from "react";
import todayData from "@/data/today.json";
import { getToken, isTokenExpired } from "@/utils/cookie";

interface LangfensVisualizerProps {
  onCTA?: () => void;
}

const STATION_ROUTES: Record<string, string> = {
  today: "/practice/reading",
  bbc: "/practice/listening",
  ted: "/practice/writing",
  daily: "/speaking",
  focus: "/speaking/read-aloud",
};

const SOURCE_ROUTES: Record<string, string> = {
  "src-spotify": "/assistant",
  "src-youtube": "/practice",
  "src-speaker": "/speaking",
};

const LABEL_ROUTES: Record<string, string> = {
  "ielts reading": "/practice/reading",
  "ielts listening": "/practice/listening",
  "writing lab": "/practice/writing",
  "ai speaking": "/speaking",
  speaking: "/speaking",
  "read-aloud": "/speaking/read-aloud",
  "ai tutor": "/assistant",
  "ielts practice": "/practice",
  "voice mic": "/speaking",
};

function resolveVisualizerRoute(target: Element): string | null {
  const btn = target.closest<HTMLElement>("[data-station], [data-pui]");
  if (!btn) return null;
  const station = btn.getAttribute("data-station");
  if (station && STATION_ROUTES[station]) return STATION_ROUTES[station];
  const pui = btn.getAttribute("data-pui");
  if (pui && SOURCE_ROUTES[pui]) return SOURCE_ROUTES[pui];
  if (pui === "search-go") {
    const input = document.querySelector<HTMLInputElement>("[data-pui-search-input]");
    const q = input?.value.trim();
    return q ? `/practice?q=${encodeURIComponent(q)}` : "/practice";
  }
  const label = btn.textContent?.trim().toLowerCase() ?? "";
  return LABEL_ROUTES[label] ?? null;
}

const LEGACY_VISUALIZER_API_PREFIXES = [
  "/api/today",
  "/api/world-cues",
  "/api/brief",
  "/api/suggest",
  "/api/acoustid",
  "/api/audius",
  "/api/early-access",
  "/api/feedback",
  "/api/genius",
  "/api/music",
  "/api/nowplaying",
  "/api/recognize",
  "/api/screen-id",
  "/api/soundcloud",
  "/api/token",
  "/api/youtube-search",
];

function buildLocalVisualizerResponse(pathname: string): Response {
  let body: unknown = { ok: true };
  if (pathname.startsWith("/api/today")) {
    body = { ...todayData, day: new Date().toISOString().slice(0, 10) };
  } else if (pathname.startsWith("/api/world-cues")) {
    body = {
      ok: true,
      judge: "langfens-director-v1",
      cues: [
        { cue: "night", startSec: 0, endSec: 180, p: 0.95 },
        { cue: "rain", startSec: 30, endSec: 60, p: 0.8 },
      ],
      acts: [
        { action: "drop", atSec: 32 },
        { action: "peak", atSec: 96 },
      ],
      stanzas: [],
    };
  } else if (pathname.startsWith("/api/brief")) {
    body = {
      brief: {
        genres: ["ielts", "academic", "focus", "study"],
        character: "focused",
        vibe: "Structured Langfens IELTS study studio built for calm focus and steady progress.",
        energyArc: "Steady, distraction-free IELTS preparation flow.",
        language: "english",
        confidence: 1.0,
        dominantVocals: "spoken",
        sadOrLonely: false,
        allTimeBanger: false,
        bpm: 112,
        chantAnthem: false,
        daypart: "study",
        moves: {
          fit: [
            "pose_to_luckyDance",
            "pose_to_WaveDance",
            "pose_to_HypeDance",
            "pose_to_ElasticDance",
            "bop_hard",
          ],
        },
      },
    };
  } else if (pathname.startsWith("/api/suggest")) {
    body = {
      ok: true,
      suggestions: [
        { title: "IELTS Reading: Urban Microgrids", artist: "Langfens Studio", durationS: 1200, explicit: false },
        { title: "IELTS Listening: University Library Orientation", artist: "Langfens Studio", durationS: 900, explicit: false },
        { title: "Read-Aloud Pronunciation Drill (/θ/ vs /ð/)", artist: "Langfens Speech Lab", durationS: 360, explicit: false },
        { title: "IELTS Speaking Mock Examiner (Part 1–3)", artist: "Langfens AI Tutor", durationS: 840, explicit: false },
        { title: "IELTS Writing Task 2 Band 7+ Feedback", artist: "Langfens Writing Lab", durationS: 2400, explicit: false },
      ],
    };
  }
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

export default function LangfensVisualizer({ onCTA }: LangfensVisualizerProps) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const handleCTA = () => {
    if (onCTA) {
      onCTA();
    } else {
      const token = getToken();
      window.location.assign(token && !isTokenExpired(token) ? "/home" : "/auth/register");
    }
  };

  useEffect(() => {
    const token = getToken();
    setIsAuthenticated(Boolean(token && !isTokenExpired(token)));
  }, []);

  useEffect(() => {
    // ponytail: keep legacy music /api/* server routes deleted; satisfy bundled WebGL landing locally with zero 404s
    const origFetch = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      try {
        const rawUrl =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        const parsed = new URL(rawUrl, window.location.origin);
        if (
          parsed.origin === window.location.origin &&
          parsed.pathname.startsWith("/ui/device_")
        ) {
          return Promise.resolve(
            new Response(
              '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"></svg>',
              { status: 200, headers: { "Content-Type": "image/svg+xml" } }
            )
          );
        }
        if (
          parsed.origin === window.location.origin &&
          LEGACY_VISUALIZER_API_PREFIXES.some((p) => parsed.pathname.startsWith(p))
        ) {
          return Promise.resolve(buildLocalVisualizerResponse(parsed.pathname));
        }
      } catch {
        // Fall through to real fetch for non-URL inputs
      }
      return origFetch(input, init);
    };

    // Failsafe: never trap "Start Free" behind #boot-cover if WebGL2 is unavailable on a device
    const bootFailsafe = window.setTimeout(() => {
      const cover = document.getElementById("boot-cover");
      if (cover && !cover.classList.contains("boot-cover-done")) {
        cover.classList.add("boot-cover-done");
      }
    }, 2200);

    const cssId = "langfens-visualizer-css";
    let createdLink: HTMLLinkElement | null = null;
    if (!document.getElementById(cssId)) {
      const link = document.createElement("link");
      link.id = cssId;
      link.rel = "stylesheet";
      link.crossOrigin = "anonymous";
      link.href = "/assets/index-CQNOYxHy.css";
      document.head.appendChild(link);
      createdLink = link;
    }

    const scriptId = "langfens-visualizer-script";
    let createdScript: HTMLScriptElement | null = null;
    if (!document.getElementById(scriptId)) {
      const script = document.createElement("script");
      script.id = scriptId;
      script.type = "module";
      script.crossOrigin = "anonymous";
      script.src = "/assets/index-BSPodkCV.js";
      document.body.appendChild(script);
      createdScript = script;
    }

    // Capture-phase intercept so skill pills, source chips & search navigate directly to Langfens routes
    // instead of starting the bundled visualizer's audio-capture / Spotify / YouTube loop.
    const handleVisualizerClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const route = resolveVisualizerRoute(event.target);
      if (!route) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      window.location.assign(route);
    };

    const handleVisualizerKeydown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
      if (!event.target.matches("[data-pui-search-input]")) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      const q = event.target.value.trim();
      window.location.assign(q ? `/practice?q=${encodeURIComponent(q)}` : "/practice");
    };

    document.addEventListener("click", handleVisualizerClick, true);
    document.addEventListener("keydown", handleVisualizerKeydown, true);

    return () => {
      document.removeEventListener("click", handleVisualizerClick, true);
      document.removeEventListener("keydown", handleVisualizerKeydown, true);
      window.clearTimeout(bootFailsafe);
      window.fetch = origFetch;
      createdLink?.remove();
      createdScript?.remove();
    };
  }, []);

  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#6fa8e2]">
      {/* Inline Boot Cover matching exact original pixel-perfect engine */}
      <style dangerouslySetInnerHTML={{ __html: `
        #boot-cover {
          position: fixed; inset: 0; z-index: 350;
          background: #F5F4F5;
          --boot-inset: 30px;
          transition: transform 0.85s cubic-bezier(0.7, 0, 0.25, 1);
          font-family: "SF Pro Rounded", ui-rounded, -apple-system, "Segoe UI", system-ui, sans-serif;
        }
        #boot-cover.boot-cover-done { transform: translateX(-100.5%); pointer-events: none; }
        #boot-cover::after {
          content: '';
          position: absolute; inset: 0;
          pointer-events: none;
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.2 0 0 0 0 0.2 0 0 0 0 0.22 0 0 0 0.6 0'/%3E%3C/filter%3E%3Crect width='240' height='240' filter='url(%23g)'/%3E%3C/svg%3E");
          opacity: 0.16;
          mix-blend-mode: multiply;
          animation: boot-grain 0.45s steps(2) infinite;
        }
        @keyframes boot-grain {
          0% { background-position: 0 0; }
          50% { background-position: 71px -38px; }
          100% { background-position: -52px 89px; }
        }
        @media (prefers-reduced-motion: reduce) { #boot-cover::after { animation: none; } }
        #boot-cover.boot-cover-backdrop { background: #06070d url('/ui/cover.jpg') center/cover no-repeat; }
        #boot-cover.boot-cover-backdrop .boot-bar,
        #boot-cover.boot-cover-backdrop .boot-pct,
        #boot-cover.boot-cover-backdrop .boot-view,
        #boot-cover.boot-cover-backdrop .boot-logo { display: none; }
        .boot-view {
          position: absolute;
          right: calc(var(--boot-inset) + env(safe-area-inset-right, 0px));
          bottom: calc(var(--boot-inset) + env(safe-area-inset-bottom, 0px));
          width: min(52vw, 640px);
          display: flex; flex-direction: column; align-items: flex-end; text-align: right; gap: 12px;
        }
        .boot-brand-pill {
          display: inline-flex; align-items: center;
          padding: 6px 14px; border-radius: 999px;
          border: 2px solid #93C5FD; background: #EFF6FF; color: #1D4ED8;
          font-size: 13px; font-weight: 800; letter-spacing: 0.02em;
          box-shadow: 0 3px 0 #DBEAFE;
        }
        .boot-brand-title {
          margin: 0; color: #0F172A;
          font-size: clamp(28px, 4vw, 52px); font-weight: 800; line-height: 1.08;
          letter-spacing: -0.025em;
        }
        .boot-brand-subtitle {
          margin: 0; max-width: 460px; color: #475569;
          font-size: clamp(14px, 1.4vw, 17px); font-weight: 600; line-height: 1.45;
        }
        .boot-bar {
          position: absolute;
          top: calc(26px + env(safe-area-inset-top, 0px));
          left: calc(28px + env(safe-area-inset-left, 0px));
          width: min(285px, 44vw); height: 30px;
          border-radius: 999px; background: #2563EB;
        }
        .boot-bar i {
          position: absolute; top: 4px; left: 4px; bottom: 4px;
          display: block; width: 0%; min-width: 24px; max-width: calc(100% - 8px);
          border-radius: 999px; background: #fff;
          transition: width 0.35s ease;
        }
        .boot-pct {
          position: absolute;
          top: calc(62px + env(safe-area-inset-top, 0px));
          left: calc(28px + env(safe-area-inset-left, 0px));
          right: auto;
          font-size: 16px; font-weight: 700;
          color: #3E3E40; font-variant-numeric: tabular-nums;
        }
        .boot-logo {
          position: absolute;
          left: calc(28px + env(safe-area-inset-left, 0px));
          bottom: calc(22px + env(safe-area-inset-bottom, 0px));
          width: clamp(120px, 15vw, 205px);
        }
        .boot-logo svg, .boot-logo img { width: 100%; height: auto; display: block; object-fit: contain; }
        @media (max-width: 720px) {
          .boot-view {
            right: auto; left: 50%;
            transform: translateX(-50%);
            width: min(86vw, 480px);
            bottom: calc(84px + env(safe-area-inset-bottom, 0px));
            align-items: center; text-align: center;
          }
          .boot-bar { width: 40vw; height: 24px; }
          .boot-bar i { top: 3px; left: 3px; bottom: 3px; min-width: 18px; max-width: calc(100% - 6px); }
          .boot-pct {
            top: calc(56px + env(safe-area-inset-top, 0px));
            font-size: 14px;
          }
          .boot-logo { width: clamp(120px, 38vw, 180px); }
        }

        .langfens-cta-container {
          opacity: 1;
          pointer-events: auto;
          transition: opacity 0.35s ease;
        }

        /* High-contrast top-left settings gear over bright sky/clouds */
        #public-ui .pui-gear {
          mix-blend-mode: normal !important;
          background: rgba(15, 23, 42, 0.36) !important;
          -webkit-backdrop-filter: blur(8px);
          backdrop-filter: blur(8px);
          border: 1px solid rgba(255, 255, 255, 0.28) !important;
          color: #ffffff !important;
          box-shadow: 0 4px 14px rgba(15, 23, 42, 0.2);
          transition: opacity 0.22s ease, transform 0.22s ease, background 0.22s ease, border-color 0.22s ease;
        }
        #public-ui .pui-gear:hover,
        #public-ui .pui-gear.is-open {
          background: rgba(15, 23, 42, 0.56) !important;
          border-color: rgba(56, 189, 248, 0.78) !important;
        }

        /* Brand wordmark contrast + compact IELTS bridge pill above search */
        #public-ui .pui-top {
          top: 104px;
        }
        #public-ui .pui-main-logo {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          margin-bottom: 8px;
        }
        #public-ui .pui-main-logo img {
          filter: drop-shadow(0 0 2px rgba(255, 255, 255, 0.96))
            drop-shadow(0 0 12px rgba(255, 255, 255, 0.85))
            drop-shadow(0 4px 16px rgba(15, 23, 42, 0.34)) !important;
        }
        #public-ui .pui-main-logo img:hover {
          transform: scale(1.04);
          filter: drop-shadow(0 0 3px rgba(255, 255, 255, 1))
            drop-shadow(0 0 16px rgba(255, 255, 255, 0.94))
            drop-shadow(0 6px 22px rgba(37, 99, 235, 0.45)) !important;
        }
        #public-ui .pui-main-logo::after {
          content: "Free 4-Skill IELTS Prep · AI Tutor, Writing & Speaking Feedback";
          display: inline-flex;
          align-items: center;
          justify-content: center;
          max-width: min(560px, 90vw);
          text-align: center;
          padding: 6px 14px;
          border-radius: 999px;
          background: rgba(15, 23, 42, 0.56);
          -webkit-backdrop-filter: blur(10px);
          backdrop-filter: blur(10px);
          border: 1px solid rgba(255, 255, 255, 0.32);
          color: #e0f2fe;
          font-size: 11.5px;
          font-weight: 700;
          letter-spacing: 0.03em;
          line-height: 1.35;
          box-shadow: 0 4px 14px rgba(15, 23, 42, 0.22);
          pointer-events: none;
        }

        /* Ensure stations grid sits above device in stacking order */
        .pui-stations {
          z-index: 50 !important;
        }

        /* In idle mode, device text (pui-tape-idle) must not intercept pointer events over station buttons */
        #public-ui.pui-idle .pui-device * {
          pointer-events: none !important;
        }

        /* Cohesive frosted navy-blue glass across search, source chips & skill stations */
        #public-ui .pui-searchbar {
          background: rgba(15, 23, 42, 0.56) !important;
          -webkit-backdrop-filter: blur(10px);
          backdrop-filter: blur(10px);
          border: 1.5px solid rgba(255, 255, 255, 0.34) !important;
          box-shadow: 0 8px 24px rgba(15, 23, 42, 0.24) !important;
        }
        #public-ui .pui-searchbar:hover,
        #public-ui .pui-searchbar:focus-within {
          background: rgba(15, 23, 42, 0.72) !important;
          border-color: #38bdf8 !important;
        }
        #public-ui .pui-station:not(.is-on),
        html.pui-bright #public-ui .pui-station:not(.is-on) {
          background: rgba(15, 23, 42, 0.56) !important;
          -webkit-backdrop-filter: blur(10px);
          backdrop-filter: blur(10px);
          border: 1.5px solid rgba(255, 255, 255, 0.32) !important;
          color: #f8fafc !important;
          box-shadow: 0 4px 14px rgba(15, 23, 42, 0.22) !important;
          text-shadow: none !important;
        }
        #public-ui .pui-station:not(.is-on):hover,
        #public-ui .pui-station:not(.is-on):focus-visible {
          background: rgba(15, 23, 42, 0.76) !important;
          border-color: #38bdf8 !important;
          color: #ffffff !important;
          box-shadow: 0 6px 18px rgba(37, 99, 235, 0.28) !important;
          transform: translateY(-2px);
        }
        #public-ui .pui-chip-src:not(.is-on),
        html.pui-bright #public-ui .pui-chip-src:not(.is-on) {
          background: rgba(15, 23, 42, 0.56) !important;
          -webkit-backdrop-filter: blur(10px);
          backdrop-filter: blur(10px);
          border: 1.5px solid rgba(255, 255, 255, 0.32) !important;
          color: #e2e8f0 !important;
        }
        #public-ui .pui-chip-src:not(.is-on):hover,
        #public-ui .pui-chip-src:not(.is-on):focus-visible {
          background: rgba(15, 23, 42, 0.76) !important;
          border-color: #38bdf8 !important;
          color: #ffffff !important;
          transform: translateY(-1px);
        }
        #public-ui .pui-sources-label {
          color: #f8fafc;
          font-weight: 600;
          text-shadow: 0 1px 8px rgba(15, 23, 42, 0.65);
        }
        html.pui-bright #public-ui .pui-sources-label {
          color: #0f172a;
          text-shadow: 0 1px 10px rgba(255, 255, 255, 0.85);
        }

        #public-ui .pui-stations-arrow,
        html.pui-bright #public-ui .pui-stations-arrow {
          width: 36px;
          min-width: 36px;
          height: 36px;
          min-height: 36px;
          padding: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 999px;
          background: rgba(15, 23, 42, 0.56);
          -webkit-backdrop-filter: blur(8px);
          backdrop-filter: blur(8px);
          border: 1px solid rgba(255, 255, 255, 0.28);
          color: #ffffff;
          font-size: 22px;
          line-height: 1;
          text-shadow: none;
          box-shadow: 0 4px 12px rgba(15, 23, 42, 0.22);
          transition: background 0.2s ease, border-color 0.2s ease, opacity 0.2s ease;
        }
        #public-ui .pui-stations-arrow:not([disabled]):hover,
        #public-ui .pui-stations-arrow:not([disabled]):focus-visible {
          background: rgba(15, 23, 42, 0.78);
          border-color: #38bdf8;
          opacity: 1;
        }

        /* ponytail: hide leftover audio-controller / Spotify / YouTube / dev / desktop-only-nudge DOM */
        #tests-drawer,
        #dev-panel,
        #open-tests-btn,
        .pui-dock-chip,
        .pui-guide,
        .pui-player,
        .pui-radio-bar,
        .pui-share-note,
        .pui-sources-note,
        .pui-micmode,
        .pui-live {
          display: none !important;
        }

        @media (max-width: 860px) {
          #public-ui .pui-top {
            top: 112px;
          }
        }

        /* Mobile (<640px): hide PiP/Fullscreen controls and smooth right-edge fade on skill pill rail */
        @media (max-width: 639px) {
          .view-controls {
            display: none !important;
          }
          #public-ui .pui-top {
            top: 76px;
          }
          #public-ui .pui-main-logo::after {
            font-size: 10.5px;
            padding: 5px 12px;
            border-radius: 18px;
          }
          #public-ui .pui-sources {
            gap: 6px 8px;
            padding: 8px 10px;
            border-radius: 18px;
            background: rgba(15, 23, 42, 0.56);
            -webkit-backdrop-filter: blur(10px);
            backdrop-filter: blur(10px);
            border: 1px solid rgba(255, 255, 255, 0.28);
            box-shadow: 0 4px 16px rgba(15, 23, 42, 0.24);
          }
          #public-ui .pui-sources-label,
          html.pui-bright #public-ui .pui-sources-label {
            flex: 0 0 100%;
            text-align: center;
            color: #f8fafc;
            text-shadow: none;
            font-size: 11px;
            letter-spacing: 0.02em;
          }
          #public-ui .pui-chip-src {
            padding: 7px 11px;
            font-size: 12.5px;
            white-space: nowrap;
          }
          #public-ui .pui-stations-row {
            width: calc(100vw - 20px);
            gap: 4px;
          }
          #public-ui .pui-stations-grid {
            flex: 1 1 auto;
            padding: 6px 24px 6px 10px;
            gap: 8px;
            -webkit-mask-image: linear-gradient(90deg, #000 0%, #000 calc(100% - 64px), rgba(0, 0, 0, 0.35) calc(100% - 24px), transparent 100%);
            mask-image: linear-gradient(90deg, #000 0%, #000 calc(100% - 64px), rgba(0, 0, 0, 0.35) calc(100% - 24px), transparent 100%);
          }
          #public-ui .pui-stations-grid.fade-l.fade-r {
            -webkit-mask-image: linear-gradient(90deg, transparent 0%, rgba(0, 0, 0, 0.35) 20px, #000 48px, #000 calc(100% - 64px), rgba(0, 0, 0, 0.35) calc(100% - 24px), transparent 100%);
            mask-image: linear-gradient(90deg, transparent 0%, rgba(0, 0, 0, 0.35) 20px, #000 48px, #000 calc(100% - 64px), rgba(0, 0, 0, 0.35) calc(100% - 24px), transparent 100%);
          }
          #public-ui .pui-stations-grid.fade-l:not(.fade-r) {
            -webkit-mask-image: linear-gradient(90deg, transparent 0%, rgba(0, 0, 0, 0.35) 20px, #000 48px, #000 100%);
            mask-image: linear-gradient(90deg, transparent 0%, rgba(0, 0, 0, 0.35) 20px, #000 48px, #000 100%);
          }
        }
      ` }} />

      {/* Boot Cover Overlay */}
      <div id="boot-cover">
        <div className="boot-view">
          <span className="boot-brand-pill">Langfens · AI IELTS Studio</span>
          <h1 className="boot-brand-title">Master IELTS with Evidence-Grounded AI</h1>
          <p className="boot-brand-subtitle">
            Conversational AI Tutor, phoneme-level pronunciation diagnostics, and multi-agent practice across all 4 skills.
          </p>
        </div>
        <div className="boot-bar"><i data-cover-bar></i></div>
        <div className="boot-pct" data-cover-pct>0%</div>
        <div className="boot-logo" data-boot-logo>
          <img src="/logo.png" alt="Langfens" className="pui-boot-logo-img" />
        </div>
      </div>

      {/* Floating Top-Right CTA Bar: usable immediately over boot-cover and 3D scene */}
      <div className="langfens-cta-container fixed top-[calc(18px+env(safe-area-inset-top,0px))] right-4 sm:right-6 z-[450] flex items-center gap-2 sm:gap-2.5 pointer-events-auto">
        {isAuthenticated ? (
          <a
            href="/home"
            onClick={(e) => {
              if (onCTA) {
                e.preventDefault();
                onCTA();
              }
            }}
            className="inline-flex h-[40px] min-h-[40px] items-center justify-center rounded-full border-2 border-[#1D4ED8] bg-[#2563EB] px-4 sm:px-5 text-xs sm:text-sm font-extrabold text-white shadow-[0_3px_0_#1D4ED8] transition-all duration-150 hover:-translate-y-[1px] hover:bg-[#1D4ED8] hover:shadow-[0_4px_0_#1E40AF] active:translate-y-[1px] active:shadow-[0_1px_0_#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] focus-visible:ring-offset-2 cursor-pointer whitespace-nowrap"
            style={{ fontFamily: "var(--font-heading, inherit)" }}
          >
            Open Dashboard
          </a>
        ) : (
          <>
            <a
              href="/auth/login"
              className="inline-flex h-[40px] min-h-[40px] items-center justify-center rounded-full border border-white/35 bg-slate-900/75 px-3.5 sm:px-4 text-xs sm:text-sm font-bold text-white backdrop-blur-md shadow-[0_2px_10px_rgba(15,23,42,0.2)] transition-all duration-150 hover:border-[#38BDF8] hover:bg-slate-900/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] focus-visible:ring-offset-2 whitespace-nowrap"
              style={{ fontFamily: "var(--font-heading, inherit)" }}
            >
              Sign in
            </a>
            <button
              type="button"
              onClick={handleCTA}
              className="inline-flex h-[40px] min-h-[40px] items-center justify-center rounded-full border-2 border-[#1D4ED8] bg-[#2563EB] px-4 sm:px-5 text-xs sm:text-sm font-extrabold text-white shadow-[0_3px_0_#1D4ED8] transition-all duration-150 hover:-translate-y-[1px] hover:bg-[#1D4ED8] hover:shadow-[0_4px_0_#1E40AF] active:translate-y-[1px] active:shadow-[0_1px_0_#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] focus-visible:ring-offset-2 cursor-pointer whitespace-nowrap"
              style={{ fontFamily: "var(--font-heading, inherit)" }}
            >
              Start Free
            </button>
          </>
        )}
      </div>

      {/* WebGL Canvas & Public UI Mount Target */}
      <div id="app" className="w-full h-full" />
    </div>
  );
}
