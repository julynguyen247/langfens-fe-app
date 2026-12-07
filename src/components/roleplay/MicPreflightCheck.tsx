"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type MicPermissionState = "checking" | "granted" | "denied" | "prompt" | "unsupported";

export type MicPreflightCheckProps = {
  id?: string;
  selectedDeviceId?: string;
  onDeviceChange?: (deviceId: string) => void;
  compact?: boolean;
};

export function MicPreflightCheck({
  id,
  selectedDeviceId,
  onDeviceChange,
  compact = false,
}: MicPreflightCheckProps) {
  const [permState, setPermState] = useState<MicPermissionState>("checking");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState<string>(selectedDeviceId ?? "");
  const [testing, setTesting] = useState(false);
  const [vuLevel, setVuLevel] = useState(0);
  const [testError, setTestError] = useState("");
  const [signalDetected, setSignalDetected] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setTesting(false);
    setVuLevel(0);
  }, []);

  const refreshDevices = useCallback(async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.enumerateDevices
    ) {
      return;
    }
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const inputs = all.filter((d) => d.kind === "audioinput");
      setDevices(inputs);
      if (!deviceId && inputs.length > 0 && inputs[0].deviceId) {
        setDeviceId(inputs[0].deviceId);
        onDeviceChange?.(inputs[0].deviceId);
      }
    } catch {
      // ignore enumeration errors
    }
  }, [deviceId, onDeviceChange]);

  const checkPermission = useCallback(async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setPermState("unsupported");
      return;
    }

    try {
      if (navigator.permissions?.query) {
        const status = await navigator.permissions.query({
          name: "microphone" as PermissionName,
        });
        const mapState = (s: PermissionState): MicPermissionState =>
          s === "granted" ? "granted" : s === "denied" ? "denied" : "prompt";
        setPermState(mapState(status.state));
        status.onchange = () => {
          setPermState(mapState(status.state));
          if (status.state === "granted") {
            void refreshDevices();
          }
        };
      } else {
        setPermState("prompt");
      }
    } catch {
      // Firefox/Safari may throw on permissions.query({ name: "microphone" })
      setPermState("prompt");
    }
    await refreshDevices();
  }, [refreshDevices]);

  useEffect(() => {
    void checkPermission();
    const md = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    const handler = () => void refreshDevices();
    md?.addEventListener?.("devicechange", handler);
    return () => {
      md?.removeEventListener?.("devicechange", handler);
      stopMeter();
    };
  }, [checkPermission, refreshDevices, stopMeter]);

  useEffect(() => {
    if (selectedDeviceId !== undefined && selectedDeviceId !== deviceId) {
      setDeviceId(selectedDeviceId);
    }
  }, [selectedDeviceId, deviceId]);

  const startMeter = async () => {
    if (testing) {
      stopMeter();
      return;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setPermState("unsupported");
      setTestError("Microphone capture is not supported in this browser.");
      return;
    }

    setTestError("");
    setSignalDetected(false);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: deviceId
          ? {
              deviceId: { exact: deviceId },
              echoCancellation: true,
              noiseSuppression: true,
            }
          : { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      setPermState("granted");
      await refreshDevices();

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      setTesting(true);

      const tick = () => {
        if (!streamRef.current) return;
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / data.length);
        const pct = Math.min(100, Math.round(rms * 350));
        setVuLevel(pct);
        if (pct >= 8) {
          setSignalDetected(true);
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      stopMeter();
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setPermState("denied");
        setTestError(
          "Microphone access was blocked. Allow microphone access in your browser site settings and retry."
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setTestError("No microphone device found. Connect a microphone and refresh.");
      } else {
        setTestError("Could not start microphone test. Check device connections.");
      }
    }
  };

  const badgeStyles: Record<MicPermissionState, string> = {
    checking: "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]",
    granted: "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
    prompt: "border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]",
    denied: "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C]",
    unsupported: "border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]",
  };

  const badgeLabels: Record<MicPermissionState, string> = {
    checking: "Checking mic…",
    granted: "Mic Ready",
    prompt: "Permission Needed",
    denied: "Mic Blocked",
    unsupported: "Mic Unsupported",
  };

  return (
    <section
      id={id}
      aria-label="Microphone preflight check"
      className={`rounded-[16px] border-2 border-[#E2E8F0] bg-white ${
        compact ? "p-3.5" : "p-4 sm:p-5"
      } space-y-3 shadow-[0_2px_0_#E2E8F0]`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-extrabold text-[#0F172A]">
            Microphone Check
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeStyles[permState]}`}
          >
            {badgeLabels[permState]}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void startMeter()}
            disabled={permState === "unsupported"}
            className={`inline-flex h-10 min-h-[40px] items-center rounded-[10px] border-2 px-3 text-xs font-bold transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
              testing
                ? "border-[#B91C1C] bg-[#DC2626] text-white"
                : "border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]"
            }`}
          >
            {testing ? "Stop Mic Test" : "Test Microphone"}
          </button>
          <button
            type="button"
            onClick={() => void checkPermission()}
            className="inline-flex h-10 min-h-[40px] items-center rounded-[10px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs font-bold text-[#334155] hover:bg-[#F1F5F9]"
          >
            Recheck
          </button>
        </div>
      </div>

      {!testing && permState !== "denied" && permState !== "unsupported" && (
        <p className="text-xs font-medium text-[#64748B]">
          Click Test Microphone and speak normally — the bar below turns green when your voice is detected.
        </p>
      )}

      {/* Input device selector */}
      {devices.length > 0 && (
        <label className="block space-y-1 text-xs font-bold text-[#475569]">
          <span>Input Device</span>
          <select
            value={deviceId}
            onChange={(e) => {
              const next = e.target.value;
              setDeviceId(next);
              onDeviceChange?.(next);
              if (testing) stopMeter();
            }}
            className="duo-input block h-9 w-full px-3 text-xs font-semibold text-[#0F172A]"
          >
            {devices.map((dev, index) => (
              <option key={dev.deviceId || index} value={dev.deviceId}>
                {dev.label || `Microphone ${index + 1}`}
              </option>
            ))}
          </select>
        </label>
      )}

      {/* Live Audio VU Meter */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] font-bold text-[#64748B]">
          <span>Live Input Level</span>
          <span className="tabular-nums">
            {testing
              ? signalDetected
                ? `Signal OK (${vuLevel}%)`
                : `Speak to test (${vuLevel}%)`
              : "Idle"}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Microphone input volume"
          aria-valuenow={vuLevel}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2.5 w-full overflow-hidden rounded-full border border-[#CBD5E1] bg-[#F1F5F9]"
        >
          <div
            className={`h-full transition-all duration-75 ${
              vuLevel > 75
                ? "bg-[#FF9600]"
                : vuLevel > 12
                ? "bg-[#58CC02]"
                : "bg-[#38BDF8]"
            }`}
            style={{ width: `${vuLevel}%` }}
          />
        </div>
      </div>

      {/* Denied recovery instructions */}
      {permState === "denied" && (
        <div
          role="alert"
          className="rounded-[12px] border-2 border-[#FDA4AF] bg-[#FFF1F2] p-3 text-xs text-[#9F1239] space-y-1.5"
        >
          <p className="font-extrabold">How to re-enable microphone access:</p>
          <ol className="list-decimal pl-4 space-y-0.5 font-medium">
            <li>
              Click the padlock or tune icon in your browser&apos;s address bar.
            </li>
            <li>
              Change <strong>Microphone</strong> from <em>Block</em> to{" "}
              <em>Allow</em>.
            </li>
            <li>
              Click <strong>Recheck</strong> above or reload this page.
            </li>
          </ol>
        </div>
      )}

      {testError && permState !== "denied" && (
        <p role="alert" className="text-xs font-semibold text-[#B91C1C]">
          {testError}
        </p>
      )}
    </section>
  );
}
