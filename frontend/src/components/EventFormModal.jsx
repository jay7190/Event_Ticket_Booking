import { useEffect, useState } from "react";
import { extractApiError } from "../api/auth";
import { createEvent, updateEvent } from "../api/events";
import { useToast } from "../context/ToastContext";
import { CATEGORY_OPTIONS, toDateTimeLocalValue } from "../utils/formatters";
import { AlertBanner, FormField } from "./AuthLayout";

const PRESET_PASS_TIERS = [
  { name: "Gold", seating_location: "Upper Gallery - Wing A & B", price: "499.00", seats_available: "50" },
  { name: "Platinum", seating_location: "Main Floor Center - Row D to G", price: "999.00", seats_available: "30" },
  { name: "Diamond", seating_location: "VIP Lounge & Front Rows A to C", price: "1999.00", seats_available: "20" },
  { name: "Fan Pit", seating_location: "Front Stage Standing Zone", price: "2999.00", seats_available: "15" },
];

function buildInitialValues(event) {
  if (!event) {
    return {
      code: "",
      name: "",
      description: "",
      poster_url: "",
      venue: "",
      category: "concert",
      date_time: "",
      price: "",
      seats_available: "",
      passes: [],
    };
  }
  return {
    code: event.code || "",
    name: event.name || "",
    description: event.description || "",
    poster_url: event.poster_url || "",
    venue: event.venue || "",
    category: event.category || "concert",
    date_time: toDateTimeLocalValue(event.date_time),
    price: String(event.price ?? ""),
    seats_available: String(event.seats_available ?? ""),
    passes: Array.isArray(event.passes)
      ? event.passes.map((p) => ({
          name: p.name || "",
          seating_location: p.seating_location || "",
          price: String(p.price ?? ""),
          seats_available: String(p.seats_available ?? ""),
        }))
      : [],
  };
}

export default function EventFormModal({ event, onClose, onSaved }) {
  const toast = useToast();
  const isEditing = Boolean(event);

  const [values, setValues] = useState(() => buildInitialValues(event));
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setValues(buildInitialValues(event));
    setFieldErrors({});
    setServerError("");
  }, [event]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, isSubmitting]);

  function handleChange(field) {
    return (e) => {
      setValues((prev) => ({ ...prev, [field]: e.target.value }));
      if (fieldErrors[field]) {
        setFieldErrors((prev) => ({ ...prev, [field]: "" }));
      }
      if (serverError) setServerError("");
    };
  }

  function handlePassChange(index, field, value) {
    setValues((prev) => {
      const nextPasses = prev.passes.map((item, idx) =>
        idx === index ? { ...item, [field]: value } : item
      );
      return { ...prev, passes: nextPasses };
    });
    if (fieldErrors.passes) {
      setFieldErrors((prev) => ({ ...prev, passes: "" }));
    }
    if (serverError) setServerError("");
  }

  function handleAddPassTier() {
    setValues((prev) => ({
      ...prev,
      passes: [
        ...prev.passes,
        { name: "", seating_location: "", price: "", seats_available: "" },
      ],
    }));
  }

  function handleLoadPresetTiers() {
    setValues((prev) => ({
      ...prev,
      passes: PRESET_PASS_TIERS.map((tier) => ({ ...tier })),
    }));
    setFieldErrors((prev) => ({ ...prev, passes: "", price: "", seats_available: "" }));
  }

  function handleRemovePassTier(index) {
    setValues((prev) => ({
      ...prev,
      passes: prev.passes.filter((_, idx) => idx !== index),
    }));
  }

  function validate() {
    const errors = {};
    if (!values.code.trim()) errors.code = "Event code is required.";
    if (!values.name.trim()) errors.name = "Event name is required.";
    if (!values.venue.trim()) errors.venue = "Venue is required.";
    if (!values.date_time) errors.date_time = "Date and time are required.";

    if (values.passes.length > 0) {
      const seen = new Set();
      for (let i = 0; i < values.passes.length; i += 1) {
        const tier = values.passes[i];
        const tierName = tier.name.trim();
        const tierPrice = Number(tier.price);
        const tierSeats = Number(tier.seats_available);
        if (!tierName || !tier.seating_location.trim()) {
          errors.passes = `Pass #${i + 1} needs both a name and seating location.`;
          break;
        }
        if (seen.has(tierName.toLowerCase())) {
          errors.passes = `Duplicate pass tier "${tierName}".`;
          break;
        }
        seen.add(tierName.toLowerCase());
        if (tier.price === "" || Number.isNaN(tierPrice) || tierPrice < 0) {
          errors.passes = `Pass "${tierName}" needs a valid price >= 0.`;
          break;
        }
        if (
          tier.seats_available === "" ||
          !Number.isInteger(tierSeats) ||
          tierSeats < 0
        ) {
          errors.passes = `Pass "${tierName}" needs a whole seat count >= 0.`;
          break;
        }
      }
      return errors;
    }

    const priceNum = Number(values.price);
    if (values.price === "" || Number.isNaN(priceNum) || priceNum < 0) {
      errors.price = "Price must be 0 or greater.";
    }

    const seatsNum = Number(values.seats_available);
    if (
      values.seats_available === "" ||
      !Number.isInteger(seatsNum) ||
      seatsNum < 0
    ) {
      errors.seats_available = "Seats must be a whole number >= 0.";
    }
    return errors;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setIsSubmitting(true);
    setServerError("");

    const payload = {
      code: values.code.trim(),
      name: values.name.trim(),
      description: values.description.trim(),
      poster_url: values.poster_url.trim(),
      venue: values.venue.trim(),
      category: values.category,
      date_time: new Date(values.date_time).toISOString(),
    };

    if (values.passes.length > 0) {
      payload.passes = values.passes.map((tier) => ({
        name: tier.name.trim(),
        seating_location: tier.seating_location.trim(),
        price: Number(tier.price).toFixed(2),
        seats_available: Number(tier.seats_available),
      }));
    } else {
      payload.price = Number(values.price).toFixed(2);
      payload.seats_available = Number(values.seats_available);
      if (isEditing) {
        payload.passes = [];
      }
    }

    try {
      const saved = isEditing
        ? await updateEvent(event.id, payload)
        : await createEvent(payload);
      toast.success(isEditing ? "Event updated." : "Event created.");
      onSaved(saved, isEditing);
    } catch (err) {
      const msg = extractApiError(err, "Unable to save event.");
      setServerError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-form-title"
      className="fixed inset-0 z-40 flex items-start sm:items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs overflow-y-auto"
    >
      <div className="my-auto w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 id="event-form-title" className="text-xl font-bold text-slate-900">
            {isEditing ? "Update Event" : "Create Event"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close event dialog"
            className="rounded-lg px-2 py-1 text-sm font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            ✕
          </button>
        </div>

        <AlertBanner variant="error" message={serverError} />

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              id="event-code"
              label="Event code"
              value={values.code}
              onChange={handleChange("code")}
              placeholder="EVT-101"
              disabled={isSubmitting}
              error={fieldErrors.code}
            />
            <div>
              <label
                htmlFor="event-category"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Category
              </label>
              <select
                id="event-category"
                value={values.category}
                onChange={handleChange("category")}
                disabled={isSubmitting}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:border-indigo-500 focus-visible:ring-indigo-200"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <FormField
            id="event-name"
            label="Event name"
            value={values.name}
            onChange={handleChange("name")}
            placeholder="Summer Jazz Night"
            disabled={isSubmitting}
            error={fieldErrors.name}
          />

          <div>
            <label
              htmlFor="event-description"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Description (optional)
            </label>
            <textarea
              id="event-description"
              rows={3}
              value={values.description}
              onChange={handleChange("description")}
              placeholder="Lineup, highlights, or venue notes..."
              disabled={isSubmitting}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:border-indigo-500 focus-visible:ring-indigo-200 disabled:bg-slate-100"
            />
          </div>

          <FormField
            id="event-poster-url"
            label="Poster image URL (optional)"
            type="url"
            value={values.poster_url}
            onChange={handleChange("poster_url")}
            placeholder="https://example.com/poster.jpg"
            required={false}
            disabled={isSubmitting}
          />

          <FormField
            id="event-venue"
            label="Venue"
            value={values.venue}
            onChange={handleChange("venue")}
            placeholder="Blue Note Arena"
            disabled={isSubmitting}
            error={fieldErrors.venue}
          />

          <FormField
            id="event-date"
            label="Date & time"
            type="datetime-local"
            value={values.date_time}
            onChange={handleChange("date_time")}
            disabled={isSubmitting}
            error={fieldErrors.date_time}
          />

          {values.passes.length === 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                id="event-price"
                label="Ticket price (₹)"
                type="number"
                value={values.price}
                onChange={handleChange("price")}
                placeholder="499.00"
                disabled={isSubmitting}
                error={fieldErrors.price}
              />
              <FormField
                id="event-seats"
                label="Seats available"
                type="number"
                value={values.seats_available}
                onChange={handleChange("seats_available")}
                placeholder="100"
                disabled={isSubmitting}
                error={fieldErrors.seats_available}
              />
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  Pass Tiers &amp; Seating Locations (optional)
                </p>
                <p className="text-[11px] text-slate-500">
                  Add tiers like Gold, Platinum, Diamond, and Fan Pit with separate prices.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {values.passes.length === 0 && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleLoadPresetTiers}
                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    + Standard 4 Passes
                  </button>
                )}
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleAddPassTier}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  + Add Tier
                </button>
              </div>
            </div>

            {fieldErrors.passes && (
              <p className="text-xs font-medium text-rose-600">{fieldErrors.passes}</p>
            )}

            {values.passes.map((tier, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Pass Name
                  </label>
                  <input
                    type="text"
                    value={tier.name}
                    onChange={(e) => handlePassChange(idx, "name", e.target.value)}
                    placeholder="Diamond"
                    disabled={isSubmitting}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Seating Zone
                  </label>
                  <input
                    type="text"
                    value={tier.seating_location}
                    onChange={(e) =>
                      handlePassChange(idx, "seating_location", e.target.value)
                    }
                    placeholder="VIP Front Row A-C"
                    disabled={isSubmitting}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={tier.price}
                    onChange={(e) => handlePassChange(idx, "price", e.target.value)}
                    placeholder="1999"
                    disabled={isSubmitting}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Seats
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={tier.seats_available}
                    onChange={(e) =>
                      handlePassChange(idx, "seats_available", e.target.value)
                    }
                    placeholder="25"
                    disabled={isSubmitting}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleRemovePassTier(idx)}
                    aria-label={`Remove pass tier ${idx + 1}`}
                    className="rounded-lg px-2 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60"
            >
              {isSubmitting && (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              )}
              {isSubmitting ? "Saving..." : isEditing ? "Save Changes" : "Create Event"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
