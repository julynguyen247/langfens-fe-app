"use client";

import React, { useEffect } from "react";

interface LangfensVisualizerProps {
  onCTA?: () => void;
}

export default function LangfensVisualizer({ onCTA }: LangfensVisualizerProps) {
  const handleCTA = () => {
    if (onCTA) {
      onCTA();
    } else {
      window.location.href = "/auth/login";
    }
  };

  useEffect(() => {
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

    return () => {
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
          top: calc(22px + env(safe-area-inset-top, 0px));
          right: calc(var(--boot-inset) + env(safe-area-inset-right, 0px));
          font-size: clamp(24px, 3.2vw, 38px); font-weight: 600;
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
          .boot-pct { font-size: 22px; }
          .boot-logo { width: clamp(120px, 38vw, 180px); }
        }

        /* Pure CSS gate: Start Free button is 100% invisible while boot-cover is active */
        #boot-cover:not(.boot-cover-done) ~ .langfens-cta-container {
          opacity: 0 !important;
          pointer-events: none !important;
          visibility: hidden !important;
        }
        .langfens-cta-container {
          opacity: 1;
          pointer-events: auto;
          transition: opacity 0.5s ease;
        }

        /* Ensure stations grid sits above device in stacking order */
        .pui-stations {
          z-index: 50 !important;
        }

        /* In idle mode, device text (pui-tape-idle) must not intercept pointer events over station buttons */
        #public-ui.pui-idle .pui-device * {
          pointer-events: none !important;
        }

        /* Clean station buttons: remove heavy dark box-shadow on hover / default */
        .pui-station,
        .pui-station:hover,
        .pui-station:focus,
        .pui-station:active {
          box-shadow: none !important;
          text-shadow: none !important;
        }
        .pui-station:hover {
          background: rgba(255, 255, 255, 0.15) !important;
          border-color: #ffffff !important;
          transform: translateY(-2px);
        }
      ` }} />

      {/* Boot Cover Overlay */}
      <div id="boot-cover">
        <div className="boot-view">
          <span className="boot-brand-pill">Langfens IELTS</span>
          <h1 className="boot-brand-title">Master IELTS with structured AI feedback</h1>
          <p className="boot-brand-subtitle">
            Reading, Listening, Writing, and Speaking preparation built for your target band.
          </p>
        </div>
        <div className="boot-bar"><i data-cover-bar></i></div>
        <div className="boot-pct" data-cover-pct>0%</div>
        <div className="boot-logo" data-boot-logo>
          <img src="/logo.png" alt="Langfens" className="pui-boot-logo-img" />
        </div>
      </div>

      {/* Floating CTA Button: Automatically hidden by CSS until boot-cover gets .boot-cover-done */}
      <div className="langfens-cta-container fixed top-4 right-6 z-[300] pointer-events-auto">
        <button
          onClick={handleCTA}
          className="bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-sm border-[3px] border-[#1D4ED8] rounded-full px-6 py-2 cursor-pointer transition-colors duration-150"
          style={{ fontFamily: "var(--font-heading, inherit)" }}
        >
          Start Free
        </button>
      </div>

      {/* WebGL Canvas & Public UI Mount Target */}
      <div id="app" className="w-full h-full" />
    </div>
  );
}
