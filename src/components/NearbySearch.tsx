"use client";

import { useId, useState } from "react";
import { AlertCircle, Loader2, MapPin, Search, X } from "lucide-react";
import {
  SEARCH_RADII_KM,
  formatRadius,
  isSearchRadiusKm,
  type SearchCenter,
  type SearchRadiusKm,
} from "@/lib/geo";
import {
  RENTAL_PLACE_SEARCH,
  searchPlaces,
  type PlaceResult,
} from "@/lib/nominatim";

interface NearbySearchProps {
  /** The radius search's point, or null when there's none. */
  center: SearchCenter | null;
  radiusKm: SearchRadiusKm;
  onCenterChange: (center: SearchCenter | null) => void;
  onRadiusChange: (radiusKm: SearchRadiusKm) => void;
}

// Up to 5 places to pick from: in the Philippines, Metro Cebu first.
const PLACE_SEARCH_OPTIONS = { ...RENTAL_PLACE_SEARCH, limit: 5 };

type LookupStatus = "idle" | "searching" | "no-results" | "failed";

/**
 * The filter panel's Location section (S2-10, #102): look a place up to
 * search around it, and pick how far around. A tap on the map sets the
 * point too; both end up in PublicListingsView's `searchCenter`.
 */
export default function NearbySearch({
  center,
  radiusKm,
  onCenterChange,
  onRadiusChange,
}: NearbySearchProps) {
  const [query, setQuery] = useState(center?.label ?? "");
  const [places, setPlaces] = useState<PlaceResult[]>([]);
  const [status, setStatus] = useState<LookupStatus>("idle");

  // The labels' ids, different in each copy of this box: below lg the
  // filters can be in the page twice, in the hidden sidebar and in the
  // drawer (#316). With fixed ids, the drawer's labels would point at the
  // hidden box.
  const nearInputId = useId();
  const radiusSelectId = useId();

  // One Nominatim request per press of Find (or Enter), never while
  // typing, and none while one is on its way (AGENTS.md, "Maps and
  // location").
  const findPlaces = async () => {
    if (!query.trim() || status === "searching") return;

    setStatus("searching");
    setPlaces([]);
    try {
      const found = await searchPlaces(query, PLACE_SEARCH_OPTIONS);
      setPlaces(found);
      setStatus(found.length > 0 ? "idle" : "no-results");
    } catch (error) {
      console.error("Place lookup failed:", error);
      setStatus("failed");
    }
  };

  const pickPlace = (place: PlaceResult) => {
    onCenterChange({ lat: place.lat, lng: place.lng, label: place.shortName });
    setPlaces([]);
  };

  return (
    <div className="space-y-2.5">
      <div>
        <label
          htmlFor={nearInputId}
          className="text-muted-foreground mb-1 block text-[0.8125rem]"
        >
          Near
        </label>
        <div className="flex items-center gap-2">
          <input
            id={nearInputId}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void findPlaces();
              }
            }}
            placeholder="University, street, landmark..."
            className="border-divider bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-ring min-h-10 w-full min-w-0 rounded-lg border px-2.5 py-2 text-sm focus-visible:outline-2 max-[1023px]:min-h-11 max-[1023px]:text-base"
          />
          <button
            type="button"
            onClick={() => void findPlaces()}
            disabled={!query.trim() || status === "searching"}
            className="border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-3 text-[0.82rem] font-[710] transition-colors focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-55 max-[1023px]:min-h-11"
          >
            {status === "searching" ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="size-3.5" aria-hidden="true" />
            )}
            Find
          </button>
        </div>

        {places.length > 0 && (
          <ul
            aria-label="Places found"
            className="border-divider bg-surface mt-1.5 space-y-0.5 rounded-lg border p-1 shadow-xs"
          >
            {places.map((place) => (
              <li key={place.id}>
                <button
                  type="button"
                  onClick={() => pickPlace(place)}
                  className="text-foreground hover:bg-accent hover:text-accent-foreground flex w-full cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors"
                >
                  <MapPin
                    className="text-accent-foreground mt-0.5 size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="line-clamp-2">{place.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {status === "no-results" && (
          <p role="status" className="text-muted-foreground mt-1.5 text-xs">
            No places found. Try another name, or tap a spot on the map.
          </p>
        )}
        {status === "failed" && (
          <p
            role="alert"
            className="text-error-text mt-1.5 flex items-start gap-1.5 text-xs"
          >
            <AlertCircle
              className="mt-px size-3.5 shrink-0"
              aria-hidden="true"
            />
            Couldn&apos;t look that up right now. You can tap the map instead.
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor={radiusSelectId}
          className="text-muted-foreground mb-1 block text-[0.8125rem]"
        >
          Within
        </label>
        <select
          id={radiusSelectId}
          value={radiusKm}
          onChange={(e) => {
            const radius = Number(e.target.value);
            if (isSearchRadiusKm(radius)) onRadiusChange(radius);
          }}
          className="border-divider bg-background text-foreground focus-visible:outline-ring min-h-10 w-full cursor-pointer rounded-lg border px-2.5 py-2 text-sm focus-visible:outline-2 max-[1023px]:min-h-11 max-[1023px]:text-base"
        >
          {SEARCH_RADII_KM.map((radius) => (
            <option key={radius} value={radius}>
              {formatRadius(radius)}
            </option>
          ))}
        </select>
      </div>

      {center ? (
        <div className="border-divider bg-accent text-accent-foreground flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs">
          <span className="flex min-w-0 items-center gap-1.5">
            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              Around <strong>{center.label ?? "the pin on the map"}</strong>
            </span>
          </span>
          <button
            type="button"
            onClick={() => onCenterChange(null)}
            className="hover:bg-surface inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold transition-colors"
          >
            <X className="size-3" aria-hidden="true" />
            Clear
          </button>
        </div>
      ) : (
        <p className="text-muted-foreground text-xs leading-relaxed">
          Find a place above, or open the map and tap a spot, to see what&apos;s
          within reach.
        </p>
      )}
    </div>
  );
}
