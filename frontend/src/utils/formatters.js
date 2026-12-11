export const CATEGORY_OPTIONS = [
  { value: "concert", label: "Concert" },
  { value: "conference", label: "Conference" },
  { value: "sports", label: "Sports" },
  { value: "theatre", label: "Theatre" },
];

export const CATEGORY_BADGE_STYLES = {
  concert: "bg-violet-100 text-violet-800",
  conference: "bg-sky-100 text-sky-800",
  sports: "bg-amber-100 text-amber-800",
  theatre: "bg-rose-100 text-rose-800",
};

const DEFAULT_POSTERS = {
  concert: "/posters/concert.jpg",
  conference: "/posters/conference.jpg",
  sports: "/posters/sports.jpg",
  theatre: "/posters/theatre.jpg",
};

export function getEventPosterUrl(event) {
  if (event?.poster_url && event.poster_url.trim()) {
    return event.poster_url.trim();
  }
  return DEFAULT_POSTERS[event?.category] || DEFAULT_POSTERS.concert;
}

export function formatCurrency(amount) {
  const numeric = Number(amount);
  if (Number.isNaN(numeric)) {
    return "₹0.00";
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(numeric);
}

export function formatDateTime(isoString) {
  if (!isoString) {
    return "—";
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function isPastDateTime(isoString) {
  if (!isoString) {
    return false;
  }
  return new Date(isoString).getTime() <= Date.now();
}

export function toDateTimeLocalValue(isoString) {
  if (!isoString) {
    return "";
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const pad = (num) => String(num).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}
