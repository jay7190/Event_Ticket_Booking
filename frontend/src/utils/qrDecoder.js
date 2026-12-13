import jsQR from "jsqr";

let barcodeDetectorInstance = null;
let barcodeDetectorChecked = false;

function getBarcodeDetector() {
  if (barcodeDetectorChecked) {
    return barcodeDetectorInstance;
  }
  barcodeDetectorChecked = true;
  if (typeof window !== "undefined" && typeof window.BarcodeDetector === "function") {
    try {
      barcodeDetectorInstance = new window.BarcodeDetector({ formats: ["qr_code"] });
    } catch {
      barcodeDetectorInstance = null;
    }
  }
  return barcodeDetectorInstance;
}

function tryJsQrOnCanvas(canvas, width, height) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const imageData = ctx.getImageData(0, 0, width, height);
  const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: "attemptBoth",
  });
  return decoded?.data || null;
}

export async function decodeQrFromVideo(video, canvas) {
  if (!video || !canvas || video.readyState < 2 || video.videoWidth <= 0) {
    return null;
  }

  const detector = getBarcodeDetector();
  if (detector) {
    try {
      const codes = await detector.detect(video);
      const match = codes.find((item) => item?.rawValue);
      if (match?.rawValue) {
        return match.rawValue;
      }
    } catch {
      // Fall back to jsQR if native BarcodeDetector fails on this frame.
    }
  }

  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return tryJsQrOnCanvas(canvas, canvas.width, canvas.height);
}

export async function decodeQrFromImage(img) {
  const detector = getBarcodeDetector();
  if (detector) {
    try {
      const codes = await detector.detect(img);
      const match = codes.find((item) => item?.rawValue);
      if (match?.rawValue) {
        return match.rawValue;
      }
    } catch {
      // Fall back to multi-scale jsQR scanning.
    }
  }

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return null;
  }

  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  const maxNative = Math.max(naturalW, naturalH);
  const candidateMaxDims = [1200, 800, 480].filter((d) => d <= maxNative);
  if (candidateMaxDims.length === 0 || maxNative < 1200) {
    candidateMaxDims.unshift(maxNative);
  }

  for (const maxDim of candidateMaxDims) {
    const scale = maxDim / maxNative;
    const targetW = Math.max(1, Math.round(naturalW * scale));
    const targetH = Math.max(1, Math.round(naturalH * scale));
    canvas.width = targetW;
    canvas.height = targetH;
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const fullMatch = tryJsQrOnCanvas(canvas, targetW, targetH);
    if (fullMatch) {
      return fullMatch;
    }
  }

  // Try a centered 65% crop for mobile camera shots where the ticket sits in the middle.
  const cropW = Math.max(1, Math.round(naturalW * 0.65));
  const cropH = Math.max(1, Math.round(naturalH * 0.65));
  const sx = Math.round((naturalW - cropW) / 2);
  const sy = Math.round((naturalH - cropH) / 2);
  const outScale = Math.min(1, 900 / Math.max(cropW, cropH));
  const outW = Math.max(1, Math.round(cropW * outScale));
  const outH = Math.max(1, Math.round(cropH * outScale));
  canvas.width = outW;
  canvas.height = outH;
  ctx.clearRect(0, 0, outW, outH);
  ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, outW, outH);
  return tryJsQrOnCanvas(canvas, outW, outH);
}
