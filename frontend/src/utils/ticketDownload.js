import { formatCurrency, formatDateTime } from "./formatters";

function triggerBlobDownload(blob, filename) {
  const createUrl = typeof URL !== "undefined" && typeof URL.createObjectURL === "function";
  if (!createUrl) {
    return false;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

function loadSvgAsImage(svgElement) {
  return new Promise((resolve, reject) => {
    if (!svgElement) {
      reject(new Error("QR SVG element not found."));
      return;
    }
    const clone = svgElement.cloneNode(true);
    if (!clone.getAttribute("xmlns")) {
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    }
    const xml = new XMLSerializer().serializeToString(clone);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Unable to render QR code image."));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTruncatedText(ctx, text, x, y, maxWidth) {
  const str = String(text || "—");
  if (ctx.measureText(str).width <= maxWidth) {
    ctx.fillText(str, x, y);
    return;
  }
  let clipped = str;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  ctx.fillText(`${clipped}…`, x, y);
}

function dataUrlToBytes(dataUrl) {
  const base64 = dataUrl.split(",")[1];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function concatUint8Arrays(chunks) {
  const totalLen = chunks.reduce((sum, arr) => sum + arr.length, 0);
  const out = new Uint8Array(totalLen);
  let offset = 0;
  chunks.forEach((arr) => {
    out.set(arr, offset);
    offset += arr.length;
  });
  return out;
}

function encodeAscii(str) {
  return new TextEncoder().encode(str);
}

// Assemble a valid PDF 1.4 binary embedding JPEG ticket card images (2 cards per A4 page).
function buildPdfFromJpegCards(cards) {
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 32;
  const drawW = pageWidth - marginX * 2;
  const cardsPerPage = 2;

  const objects = [];
  const addObject = (parts) => {
    objects.push(parts);
    return objects.length; // 1-based PDF object ID
  };

  const catalogId = addObject([]);
  const pagesId = addObject([]);
  const pageIds = [];

  for (let start = 0; start < cards.length; start += cardsPerPage) {
    const slice = cards.slice(start, start + cardsPerPage);
    const xObjRefs = [];
    const contentCmds = [];
    let currentTopY = pageHeight - 48;

    slice.forEach((card, idx) => {
      const imgId = addObject([
        encodeAscii(
          `<< /Type /XObject /Subtype /Image /Width ${card.pixelWidth} /Height ${card.pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${card.jpegBytes.length} >>\nstream\n`
        ),
        card.jpegBytes,
        encodeAscii("\nendstream"),
      ]);
      const imName = `/Im${idx}`;
      xObjRefs.push(`${imName} ${imgId} 0 R`);

      const drawH = drawW * (card.pixelHeight / card.pixelWidth);
      const yBottom = currentTopY - drawH;
      contentCmds.push(`q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${marginX} ${yBottom.toFixed(2)} cm ${imName} Do Q`);
      currentTopY = yBottom - 26;
    });

    const contentStream = contentCmds.join("\n");
    const contentId = addObject([
      encodeAscii(`<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream`),
    ]);

    const pageId = addObject([
      encodeAscii(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << ${xObjRefs.join(
          " "
        )} >> >> /Contents ${contentId} 0 R >>`
      ),
    ]);
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = [encodeAscii(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`)];
  objects[pagesId - 1] = [
    encodeAscii(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`),
  ];

  const chunks = [encodeAscii("%PDF-1.4\n")];
  const offsets = [0];
  let byteOffset = chunks[0].length;

  objects.forEach((parts, index) => {
    offsets.push(byteOffset);
    const header = encodeAscii(`${index + 1} 0 obj\n`);
    const footer = encodeAscii("\nendobj\n");
    const body = concatUint8Arrays([header, ...parts, footer]);
    chunks.push(body);
    byteOffset += body.length;
  });

  const xrefOffset = byteOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(encodeAscii(xref));

  return new Blob(chunks, { type: "application/pdf" });
}

function escapePdfText(value) {
  return String(value ?? "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

// Text-only PDF fallback when canvas 2D context is unavailable (e.g. headless DOM tests).
function buildTextPdfFallback(booking, tickets) {
  const details = booking.event_details;
  const lines = [
    `StagePass E-Ticket - Booking #${booking.id}`,
    `Event: ${details?.name || `Event #${booking.event}`}`,
    `Venue: ${details?.venue || "-"}`,
    `Status: ${booking.status}`,
    ...tickets.map((t) => `Ticket #${t.ticket_number}: ${t.ticket_code}`),
  ];
  const streamText = [
    "BT",
    "/F1 12 Tf",
    "48 780 Td",
    "18 TL",
    ...lines.map((line, i) => (i === 0 ? `(${escapePdfText(line)}) Tj` : `T* (${escapePdfText(line)}) Tj`)),
    "ET",
  ].join("\n");

  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${streamText.length} >>\nstream\n${streamText}\nendstream`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objs.forEach((body, idx) => {
    offsets.push(pdf.length);
    pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return new Blob([pdf], { type: "application/pdf" });
}

function renderTicketCardToJpeg(booking, ticket, qrImage) {
  const details = booking.event_details;
  const totalCount = Math.max(1, Number(booking.tickets) || 1);
  const perTicketPrice = Number(booking.total_price) / totalCount;

  const scale = 2;
  const cardW = 720;
  const cardH = 265;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  canvas.width = cardW * scale;
  canvas.height = cardH * scale;
  ctx.scale(scale, scale);

  // Solid white canvas backdrop (required for JPEG without alpha)
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, cardW, cardH);

  drawRoundedRect(ctx, 2, 2, cardW - 4, cardH - 4, 14);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#cbd5e1";
  ctx.stroke();

  // Header band
  const headerGrad = ctx.createLinearGradient(0, 0, cardW, 0);
  headerGrad.addColorStop(0, "#4f46e5");
  headerGrad.addColorStop(0.55, "#6d28d9");
  headerGrad.addColorStop(1, "#9333ea");
  ctx.fillStyle = headerGrad;
  ctx.fillRect(2, 2, cardW - 4, 64);

  ctx.fillStyle = "#e0e7ff";
  ctx.font = "600 11px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `STAGEPASS ADMIT ONE · TICKET ${ticket.ticket_number} OF ${totalCount}`,
    22,
    24
  );

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 18px system-ui, -apple-system, sans-serif";
  drawTruncatedText(ctx, details?.name || `Event #${booking.event}`, 22, 48, cardW - 150);

  drawRoundedRect(ctx, cardW - 110, 20, 88, 24, 12);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 11px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(booking.status || "confirmed").toUpperCase(), cardW - 66, 36);
  ctx.textAlign = "left";

  const drawField = (label, value, x, fy, maxW = 200, color = "#0f172a", mono = false) => {
    ctx.fillStyle = "#64748b";
    ctx.font = "500 11px system-ui, -apple-system, sans-serif";
    ctx.fillText(label, x, fy);
    ctx.fillStyle = color;
    ctx.font = mono
      ? "700 13px Consolas, monospace"
      : "600 13px system-ui, -apple-system, sans-serif";
    drawTruncatedText(ctx, value, x, fy + 17, maxW);
  };

  drawField("Ticket Code", ticket.ticket_code, 22, 92, 210, "#0f172a", true);
  drawField("Venue", details?.venue || "—", 248, 92, 220);
  drawField(
    "Event Date",
    details?.date_time ? formatDateTime(details.date_time) : "—",
    22,
    138,
    210
  );
  drawField("Ticket Price", formatCurrency(perTicketPrice), 248, 138, 220, "#047857");

  if (booking.pass_name || booking.seating_location) {
    drawField("Pass Tier", booking.pass_name || "Standard", 22, 184, 210, "#4338ca");
    drawField("Seating Zone", booking.seating_location || "General", 248, 184, 220);
  } else {
    drawField("Order ID", `#${booking.id}`, 22, 184, 210);
    drawField("Mobile", booking.mobile_number || "—", 248, 184, 220, "#0f172a", true);
  }

  if ((booking.pass_name || booking.seating_location) && booking.mobile_number) {
    ctx.fillStyle = "#64748b";
    ctx.font = "500 11px system-ui, -apple-system, sans-serif";
    ctx.fillText(`Mobile: ${booking.mobile_number} · Order #${booking.id}`, 22, cardH - 16);
  }

  const divX = cardW - 188;
  ctx.save();
  ctx.setLineDash([5, 5]);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(divX, 78);
  ctx.lineTo(divX, cardH - 16);
  ctx.stroke();
  ctx.restore();

  const qrBoxX = divX + 24;
  const qrBoxY = 84;
  const qrSize = 134;
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrSize + 14, qrSize + 14, 12);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.drawImage(qrImage, qrBoxX + 7, qrBoxY + 7, qrSize, qrSize);

  ctx.fillStyle = "#475569";
  ctx.font = "600 10px Consolas, monospace";
  ctx.textAlign = "center";
  ctx.fillText(ticket.ticket_code, qrBoxX + (qrSize + 14) / 2, qrBoxY + qrSize + 29);
  ctx.textAlign = "left";

  return {
    pixelWidth: canvas.width,
    pixelHeight: canvas.height,
    jpegBytes: dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.94)),
  };
}

export async function downloadTicketPdf({ booking, tickets, containerEl, filename }) {
  if (booking?.status === "cancelled") {
    throw new Error("Cancelled tickets cannot be downloaded.");
  }

  const activeTickets = tickets.filter((t) => t.is_active !== false);
  if (activeTickets.length === 0) {
    throw new Error("All ticket QR codes are deactivated.");
  }

  const probe = document.createElement("canvas");
  const hasCanvas = typeof probe.getContext === "function" && probe.getContext("2d") !== null;
  if (!hasCanvas) {
    triggerBlobDownload(buildTextPdfFallback(booking, activeTickets), filename);
    return;
  }

  try {
    const cards = await Promise.all(
      activeTickets.map(async (ticket) => {
        const svgEl = containerEl?.querySelector(
          `[data-testid="ticket-pass-${ticket.ticket_number}"] svg`
        );
        const qrImg = await loadSvgAsImage(svgEl);
        return renderTicketCardToJpeg(booking, ticket, qrImg);
      })
    );
    const pdfBlob = buildPdfFromJpegCards(cards);
    triggerBlobDownload(pdfBlob, filename);
  } catch {
    triggerBlobDownload(buildTextPdfFallback(booking, activeTickets), filename);
  }
}
