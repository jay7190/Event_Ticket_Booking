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

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildHtmlFallback(booking, tickets, containerEl) {
  const details = booking.event_details;
  const totalCount = Math.max(1, Number(booking.tickets) || tickets.length);
  const perTicketPrice = Number(booking.total_price) / totalCount;

  const cards = tickets
    .map((ticket) => {
      const svgEl = containerEl?.querySelector(
        `[data-testid="ticket-pass-${ticket.ticket_number}"] svg`
      );
      const svgMarkup = svgEl ? new XMLSerializer().serializeToString(svgEl) : "";
      return `
      <div style="border:1px solid #cbd5e1;border-radius:16px;overflow:hidden;margin-bottom:16px;background:#fff;">
        <div style="background:linear-gradient(90deg,#4f46e5,#7c3aed);color:#fff;padding:14px 18px;display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;opacity:.85;">StagePass Admit One · Ticket ${ticket.ticket_number} of ${totalCount}</div>
            <div style="font-size:18px;font-weight:700;margin-top:2px;">${escapeHtml(details?.name || `Event #${booking.event}`)}</div>
          </div>
          <span style="background:rgba(255,255,255,.2);padding:4px 10px;border-radius:999px;font-size:12px;text-transform:capitalize;">${escapeHtml(booking.status)}</span>
        </div>
        <div style="padding:18px;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;">
          <div style="font-size:13px;line-height:1.6;">
            <div><strong>Code:</strong> <code>${escapeHtml(ticket.ticket_code)}</code></div>
            <div><strong>Venue:</strong> ${escapeHtml(details?.venue || "—")}</div>
            <div><strong>Date:</strong> ${escapeHtml(details?.date_time ? formatDateTime(details.date_time) : "—")}</div>
            <div><strong>Price:</strong> ${escapeHtml(formatCurrency(perTicketPrice))}</div>
            ${booking.pass_name ? `<div><strong>Pass Tier:</strong> ${escapeHtml(booking.pass_name)}</div>` : ""}
            ${booking.seating_location ? `<div><strong>Seating:</strong> ${escapeHtml(booking.seating_location)}</div>` : ""}
            ${booking.mobile_number ? `<div><strong>Mobile:</strong> ${escapeHtml(booking.mobile_number)}</div>` : ""}
          </div>
          <div style="border:1px solid #e2e8f0;border-radius:12px;padding:8px;background:#fff;">${svgMarkup}</div>
        </div>
      </div>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>StagePass Booking #${booking.id}</title></head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;max-width:720px;margin:24px auto;padding:0 16px;">
  ${cards}
</body>
</html>`;
}

export async function downloadTicketPasses({ booking, tickets, containerEl, filename }) {
  const canvas = document.createElement("canvas");
  const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;

  if (!ctx) {
    const html = buildHtmlFallback(booking, tickets, containerEl);
    triggerBlobDownload(
      new Blob([html], { type: "text/html;charset=utf-8" }),
      filename.replace(/\.png$/i, ".html")
    );
    return;
  }

  try {
    const details = booking.event_details;
    const totalCount = Math.max(1, Number(booking.tickets) || tickets.length);
    const perTicketPrice = Number(booking.total_price) / totalCount;

    const qrImages = await Promise.all(
      tickets.map((ticket) => {
        const svgEl = containerEl?.querySelector(
          `[data-testid="ticket-pass-${ticket.ticket_number}"] svg`
        );
        return loadSvgAsImage(svgEl);
      })
    );

    const scale = 2;
    const width = 760;
    const pad = 24;
    const cardW = width - pad * 2;
    const cardH = 265;
    const gap = 20;
    const height = pad * 2 + tickets.length * cardH + Math.max(0, tickets.length - 1) * gap;

    canvas.width = width * scale;
    canvas.height = height * scale;
    ctx.scale(scale, scale);

    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(0, 0, width, height);

    tickets.forEach((ticket, index) => {
      const y = pad + index * (cardH + gap);

      // Card container
      ctx.save();
      drawRoundedRect(ctx, pad, y, cardW, cardH, 16);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#cbd5e1";
      ctx.stroke();
      ctx.clip();

      // Header band
      const headerGrad = ctx.createLinearGradient(pad, y, pad + cardW, y);
      headerGrad.addColorStop(0, "#4f46e5");
      headerGrad.addColorStop(0.55, "#6d28d9");
      headerGrad.addColorStop(1, "#9333ea");
      ctx.fillStyle = headerGrad;
      ctx.fillRect(pad, y, cardW, 66);

      ctx.fillStyle = "#e0e7ff";
      ctx.font = "600 11px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        `STAGEPASS ADMIT ONE · TICKET ${ticket.ticket_number} OF ${totalCount}`,
        pad + 20,
        y + 24
      );

      ctx.fillStyle = "#ffffff";
      ctx.font = "700 18px system-ui, -apple-system, sans-serif";
      drawTruncatedText(ctx, details?.name || `Event #${booking.event}`, pad + 20, y + 48, cardW - 140);

      // Status pill
      drawRoundedRect(ctx, pad + cardW - 102, y + 20, 82, 24, 12);
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "600 11px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(booking.status || "confirmed").toUpperCase(), pad + cardW - 61, y + 36);
      ctx.textAlign = "left";

      // Metadata grid on left
      const leftX = pad + 20;
      const col2X = pad + 245;
      const bodyY = y + 92;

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

      drawField("Ticket Code", ticket.ticket_code, leftX, bodyY, 210, "#0f172a", true);
      drawField("Venue", details?.venue || "—", col2X, bodyY, 215);

      drawField(
        "Event Date",
        details?.date_time ? formatDateTime(details.date_time) : "—",
        leftX,
        bodyY + 46,
        210
      );
      drawField("Ticket Price", formatCurrency(perTicketPrice), col2X, bodyY + 46, 215, "#047857");

      if (booking.pass_name || booking.seating_location) {
        drawField("Pass Tier", booking.pass_name || "Standard", leftX, bodyY + 92, 210, "#4338ca");
        drawField("Seating Zone", booking.seating_location || "General", col2X, bodyY + 92, 215);
      } else {
        drawField("Order ID", `#${booking.id}`, leftX, bodyY + 92, 210);
        drawField("Mobile", booking.mobile_number || "—", col2X, bodyY + 92, 215, "#0f172a", true);
      }

      if ((booking.pass_name || booking.seating_location) && booking.mobile_number) {
        ctx.fillStyle = "#64748b";
        ctx.font = "500 11px system-ui, -apple-system, sans-serif";
        ctx.fillText(`Mobile: ${booking.mobile_number} · Order #${booking.id}`, leftX, y + cardH - 18);
      }

      // Dashed divider before QR box
      const divX = pad + cardW - 185;
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(divX, y + 78);
      ctx.lineTo(divX, y + cardH - 16);
      ctx.stroke();
      ctx.restore();

      // QR frame + code
      const qrBoxX = divX + 25;
      const qrBoxY = y + 86;
      const qrSize = 136;
      drawRoundedRect(ctx, qrBoxX, qrBoxY, qrSize + 14, qrSize + 14, 12);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.drawImage(qrImages[index], qrBoxX + 7, qrBoxY + 7, qrSize, qrSize);

      ctx.fillStyle = "#475569";
      ctx.font = "600 10px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(ticket.ticket_code, qrBoxX + (qrSize + 14) / 2, qrBoxY + qrSize + 29);
      ctx.textAlign = "left";

      ctx.restore();
    });

    await new Promise((resolve, reject) => {
      if (typeof canvas.toBlob !== "function") {
        reject(new Error("Canvas toBlob unavailable."));
        return;
      }
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error("Empty PNG blob."));
          return;
        }
        triggerBlobDownload(blob, filename);
        resolve();
      }, "image/png");
    });
  } catch {
    const html = buildHtmlFallback(booking, tickets, containerEl);
    triggerBlobDownload(
      new Blob([html], { type: "text/html;charset=utf-8" }),
      filename.replace(/\.png$/i, ".html")
    );
  }
}
