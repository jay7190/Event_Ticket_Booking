import jsQR from "jsqr";
import { useCallback, useEffect, useRef, useState } from "react";
import { extractApiError } from "../api/auth";
import { verifyTicketQr } from "../api/bookings";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { formatDateTime } from "../utils/formatters";

export default function ScannerPage() {
  const { user } = useAuth();
  const toast = useToast();

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const inputRef = useRef(null);
  const lastScannedRef = useRef({ code: "", at: 0 });
  const isSubmittingRef = useRef(false);

  const [codeInput, setCodeInput] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraNotice, setCameraNotice] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const [scanHistory, setScanHistory] = useState([]);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const submitScan = useCallback(
    async (rawPayload) => {
      const cleaned = String(rawPayload || "").trim();
      if (!cleaned || isSubmittingRef.current) {
        return;
      }

      isSubmittingRef.current = true;
      setIsChecking(true);
      try {
        const data = await verifyTicketQr(cleaned);
        const entry = {
          ok: true,
          timestamp: new Date().toISOString(),
          data,
        };
        setLastResult(entry);
        setScanHistory((prev) => [entry, ...prev].slice(0, 20));
        setCodeInput("");
        toast.success(`Admitted ${data.ticket_code} (${data.buyer_username})`);
      } catch (err) {
        const message = extractApiError(err, "Ticket QR code is invalid or deactivated.");
        const entry = {
          ok: false,
          timestamp: new Date().toISOString(),
          rawCode: cleaned,
          message,
        };
        setLastResult(entry);
        setScanHistory((prev) => [entry, ...prev].slice(0, 20));
        toast.error(message);
      } finally {
        isSubmittingRef.current = false;
        setIsChecking(false);
        inputRef.current?.focus();
      }
    },
    [toast]
  );

  const scanVideoFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) {
      return;
    }

    if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
          inversionAttempts: "dontInvert",
        });

        if (decoded?.data) {
          const now = Date.now();
          const sameAsRecent =
            decoded.data === lastScannedRef.current.code &&
            now - lastScannedRef.current.at < 3000;
          if (!sameAsRecent && !isSubmittingRef.current) {
            lastScannedRef.current = { code: decoded.data, at: now };
            submitScan(decoded.data);
          }
        }
      }
    }

    rafRef.current = requestAnimationFrame(scanVideoFrame);
  }, [submitScan]);

  async function startCamera() {
    setCameraNotice("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraNotice(
        "Live camera stream requires HTTPS on mobile browsers. Use 'Scan QR Photo' below or enter the ticket code manually."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
          rafRef.current = requestAnimationFrame(scanVideoFrame);
        }
      }, 0);
    } catch {
      setCameraNotice(
        "Camera permission blocked or unavailable (mobile HTTP connections block live video). Use 'Scan QR Photo' or type/scan the ticket code."
      );
    }
  }

  async function handleImageUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setCameraNotice("");
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Could not read image."));
        el.src = imgUrl;
      });

      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        toast.error("Image scanning is not supported in this browser.");
        return;
      }
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height);
      if (!decoded?.data) {
        toast.error("No QR code detected in that photo. Try holding closer or typing the code.");
        return;
      }
      await submitScan(decoded.data);
    } catch {
      toast.error("Unable to read the selected QR image.");
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  }

  function handleManualSubmit(e) {
    e.preventDefault();
    submitScan(codeInput);
  }

  return (
    <section aria-labelledby="scanner-heading" className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-semibold text-emerald-800">
            Venue Gate Check-In · Operator: {user?.username || "Staff"}
          </span>
          <h1
            id="scanner-heading"
            className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
          >
            QR Ticket Gate Scanner
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Scan an attendee&apos;s QR code once to admit entry. Cancelled or already-scanned tickets are blocked automatically.
          </p>
        </div>
      </div>

      {/* Camera + Manual Scanner Panel */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">Camera &amp; Photo Scan</h2>
            <div className="flex items-center gap-2">
              {cameraActive ? (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  Stop Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startCamera}
                  className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  Start Live Camera
                </button>
              )}
            </div>
          </div>

          <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-950 text-center">
            {cameraActive ? (
              <video
                ref={videoRef}
                playsInline
                muted
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="p-6 text-slate-300 space-y-2">
                <p className="text-sm font-semibold text-white">Camera preview paused</p>
                <p className="text-xs text-slate-400">
                  Start the live camera or take a quick photo of the guest&apos;s QR code below.
                </p>
              </div>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {cameraNotice && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
              {cameraNotice}
            </p>
          )}

          <div>
            <label
              htmlFor="qr-photo-input"
              className="flex cursor-pointer items-center justify-center rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
            >
              Scan QR Photo / Camera Shot
            </label>
            <input
              id="qr-photo-input"
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleImageUpload}
              className="sr-only"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Handheld Scanner / Manual Code
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Point a USB/Bluetooth QR scanner at this box or type the ticket code (e.g.{" "}
                <code>SP-00001-01-...</code>).
              </p>
            </div>

            <form onSubmit={handleManualSubmit} className="space-y-3">
              <label htmlFor="manual-ticket-code" className="sr-only">
                Ticket code or QR payload
              </label>
              <input
                ref={inputRef}
                id="manual-ticket-code"
                type="text"
                autoFocus
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                disabled={isChecking}
                placeholder="Scan QR or type SP-00001-01-XXXXXX"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:border-indigo-500 focus-visible:ring-indigo-200"
              />
              <button
                type="submit"
                disabled={isChecking || !codeInput.trim()}
                className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isChecking ? "Verifying Entry..." : "Verify & Admit Entry"}
              </button>
            </form>
          </div>

          {lastResult && (
            <div
              role="status"
              data-testid="scan-decision-card"
              className={`rounded-2xl border-2 p-4 space-y-2 ${
                lastResult.ok
                  ? "border-emerald-500 bg-emerald-50 text-emerald-950"
                  : "border-rose-500 bg-rose-50 text-rose-950"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${
                    lastResult.ok
                      ? "bg-emerald-600 text-white"
                      : "bg-rose-600 text-white"
                  }`}
                >
                  {lastResult.ok ? "Entry Granted" : "Entry Denied"}
                </span>
                <span className="text-[11px] font-medium opacity-75">
                  {formatDateTime(lastResult.timestamp)}
                </span>
              </div>

              {lastResult.ok ? (
                <div className="space-y-1 text-xs sm:text-sm">
                  <p className="font-bold text-base">{lastResult.data.event_name}</p>
                  <p className="font-mono text-xs font-semibold">
                    {lastResult.data.ticket_code} (Ticket {lastResult.data.ticket_number} of{" "}
                    {lastResult.data.total_tickets})
                  </p>
                  <p>
                    Guest: <strong>{lastResult.data.buyer_username}</strong>
                    {lastResult.data.mobile_number ? ` · ${lastResult.data.mobile_number}` : ""}
                  </p>
                  <p>
                    Pass: <strong>{lastResult.data.pass_name}</strong>
                    {lastResult.data.seating_location
                      ? ` · ${lastResult.data.seating_location}`
                      : ""}
                  </p>
                  <p className="text-xs text-emerald-800">
                    Scanned by {lastResult.data.scanned_by_username || user?.username}
                  </p>
                </div>
              ) : (
                <div className="space-y-1 text-xs sm:text-sm">
                  <p className="font-semibold">{lastResult.message}</p>
                  <p className="font-mono text-xs opacity-75">Code: {lastResult.rawCode}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Session Scan Log */}
      {scanHistory.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-slate-900">
            Recent Scans This Session ({scanHistory.length})
          </h2>
          <div className="divide-y divide-slate-100">
            {scanHistory.map((item, idx) => (
              <div
                key={`${item.timestamp}-${idx}`}
                className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between text-xs"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 font-bold ${
                      item.ok
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {item.ok ? "ADMITTED" : "BLOCKED"}
                  </span>
                  <span className="font-mono font-semibold text-slate-800">
                    {item.ok ? item.data.ticket_code : item.rawCode}
                  </span>
                  <span className="text-slate-600">
                    {item.ok
                      ? `${item.data.buyer_username} · ${item.data.event_name} (${item.data.pass_name})`
                      : item.message}
                  </span>
                </div>
                <span className="text-slate-500">{formatDateTime(item.timestamp)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
