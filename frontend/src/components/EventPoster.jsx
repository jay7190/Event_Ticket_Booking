import { useEffect, useState } from "react";
import { getEventPosterUrl } from "../utils/formatters";

const FALLBACK_GRADIENTS = {
  concert: "from-indigo-700 via-purple-700 to-fuchsia-700",
  conference: "from-slate-800 via-sky-800 to-cyan-700",
  sports: "from-amber-600 via-orange-600 to-indigo-900",
  theatre: "from-rose-900 via-red-800 to-amber-700",
};

export default function EventPoster({ event, className = "" }) {
  const posterSrc = getEventPosterUrl(event);
  const [failedSrc, setFailedSrc] = useState(null);

  useEffect(() => {
    setFailedSrc(null);
  }, [posterSrc]);

  if (failedSrc === posterSrc) {
    const gradient = FALLBACK_GRADIENTS[event?.category] || FALLBACK_GRADIENTS.concert;
    return (
      <div
        className={`flex items-end bg-gradient-to-br ${gradient} p-4 text-white ${className}`}
      >
        <span className="text-xs font-semibold uppercase tracking-wider opacity-90">
          {event?.category || "Event"}
        </span>
      </div>
    );
  }

  return (
    <img
      src={posterSrc}
      alt={`${event?.name || "Event"} poster`}
      loading="lazy"
      onError={() => setFailedSrc(posterSrc)}
      className={`object-cover ${className}`}
    />
  );
}
