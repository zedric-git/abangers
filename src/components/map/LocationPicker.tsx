"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  useMapEvents,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Search,
  MapPin,
  Loader2,
  MapPinOff,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import {
  NOMINATIM_HEADERS,
  searchPlaces,
  type PlaceResult,
} from "@/lib/nominatim";

// Fix Leaflet's default marker icon paths in Next.js bundler
const createCustomIcon = () => {
  return L.divIcon({
    className: "custom-map-pin",
    html: `
      <div style="
        display: flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 36px;
        background-color: #7c3aed;
        border: 3px solid #ffffff;
        border-radius: 50%;
        box-shadow: 0 4px 12px rgba(124, 58, 237, 0.4);
        color: white;
      ">
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-10a8 8 0 0 1 16 0Z"/>
          <circle cx="12" cy="10" r="3"/>
        </svg>
      </div>
    `,
    iconSize: [36, 36],
    iconAnchor: [18, 36],
    popupAnchor: [0, -36],
  });
};

export interface LocationAddressDetails {
  address?: string;
  city?: string;
  fullDisplayName?: string;
}

interface LocationPickerProps {
  latitude?: number | null;
  longitude?: number | null;
  onChange: (
    lat: number,
    lng: number,
    addressDetails?: LocationAddressDetails,
  ) => void;
  /** "Remove pin": the landlord took the pin off, so there's no location now. */
  onClear: () => void;
  defaultCenter?: [number, number];
}

// How long the pin has to stay put before its address is looked up (#241).
// A run of quick clicks or drags then sends one request, for the last
// spot, which keeps us inside Nominatim's usage policy of about one
// request a second (AGENTS.md, "Maps and location").
const ADDRESS_LOOKUP_DELAY_MS = 1000;

// Reverse geocode lat/lng to get street, barangay, and city
async function fetchReverseGeocode(
  lat: number,
  lng: number,
): Promise<LocationAddressDetails | undefined> {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&addressdetails=1`,
      { headers: NOMINATIM_HEADERS },
    );
    if (!response.ok) return undefined;
    const data = await response.json();
    const addr = data.address || {};

    const road =
      addr.road ||
      addr.pedestrian ||
      addr.path ||
      addr.footway ||
      addr.suburb ||
      "";
    const barangay =
      addr.suburb ||
      addr.quarter ||
      addr.neighbourhood ||
      addr.village ||
      addr.hamlet ||
      "";

    let streetAddress = "";
    if (road && barangay && road.toLowerCase() !== barangay.toLowerCase()) {
      const cleanBrgy = barangay.replace(/^barangay\s+/i, "");
      streetAddress = `${road}, Brgy. ${cleanBrgy}`;
    } else if (road) {
      streetAddress = road;
    } else if (barangay) {
      const cleanBrgy = barangay.replace(/^barangay\s+/i, "");
      streetAddress = `Brgy. ${cleanBrgy}`;
    }

    const city =
      addr.city ||
      addr.town ||
      addr.municipality ||
      addr.county ||
      addr.state_district ||
      "";

    return {
      address: streetAddress,
      city: city,
      fullDisplayName: data.display_name,
    };
  } catch (err) {
    console.error("Reverse geocoding error:", err);
    return undefined;
  }
}

// Flies the map to the pin when the pin moves: placed with a click,
// dragged, or a search result picked. `pin` is null when there's no pin.
//
// It only flies when the two numbers change (#241). It used to depend on
// the array itself, which is a new one on every render, so typing in the
// search box or any change to the form flew the map back to the pin and
// undid the landlord's panning and zooming.
//
// The first pin isn't flown to: MapContainer already opens there (zoom 16
// on a saved pin, or the zoom-13 overview when there's none). Comparing
// with the last pin, rather than skipping the effect's first run, also
// works in React's Strict Mode, which runs effects twice in development.
// Removing the pin leaves the view where it is.
function MapRecenter({ pin }: { pin: [number, number] | null }) {
  const map = useMap();
  const lat = pin?.[0];
  const lng = pin?.[1];
  const lastPin = useRef({ lat, lng });

  useEffect(() => {
    const last = lastPin.current;
    if (lat === last.lat && lng === last.lng) return;
    lastPin.current = { lat, lng };

    if (lat === undefined || lng === undefined) return;
    map.flyTo([lat, lng], Math.max(map.getZoom(), 15), { duration: 1.2 });
  }, [lat, lng, map]);

  return null;
}

// Sub-component to handle click events on the map
function MapClickHandler({
  onSelect,
}: {
  onSelect: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      onSelect(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

export default function LocationPicker({
  latitude,
  longitude,
  onChange,
  onClear,
  defaultCenter = [10.3157, 123.8854], // Cebu City default fallback
}: LocationPickerProps) {
  const hasValue = latitude != null && longitude != null;
  const currentPos: [number, number] = hasValue
    ? [latitude, longitude]
    : defaultCenter;

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<PlaceResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [detectedAddressInfo, setDetectedAddressInfo] = useState<string | null>(
    null,
  );
  const [searchError, setSearchError] = useState<string | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  const customIcon = useMemo(() => createCustomIcon(), []);

  // Counts pin moves (and removals), so only the newest one's address
  // lookup counts (#241). Without this, if the landlord moved the pin
  // twice and the first lookup answered last, its answer moved the pin,
  // Street Address and City back to the first spot. Same idea as
  // IdPhotoPicker's picksRef.
  const pinMovesRef = useRef(0);
  // The address lookup waiting for the pin to stay put, if any.
  const lookupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Forgets any address lookup for the pin so far: a waiting one is never
  // sent, and one already on its way is ignored when it answers.
  const cancelAddressLookup = useCallback(() => {
    pinMovesRef.current += 1;
    if (lookupTimerRef.current !== null) {
      clearTimeout(lookupTimerRef.current);
      lookupTimerRef.current = null;
    }
  }, []);

  // When the map goes away (e.g. the landlord leaves the page), don't
  // send a lookup for a pin nobody is looking at any more.
  useEffect(() => cancelAddressLookup, [cancelAddressLookup]);

  // Moves the pin straight away, then fills in the address fields once the
  // pin has stayed put for ADDRESS_LOOKUP_DELAY_MS.
  const updateLocationWithReverseGeocode = useCallback(
    (lat: number, lng: number) => {
      onChange(lat, lng);
      cancelAddressLookup();
      const move = pinMovesRef.current;
      setIsGeocoding(true);
      setDetectedAddressInfo(null);

      lookupTimerRef.current = setTimeout(async () => {
        lookupTimerRef.current = null;
        const details = await fetchReverseGeocode(lat, lng);
        // The pin moved again, or was removed, while this was on its way:
        // that newer move's lookup (if any) is the one that counts.
        if (move !== pinMovesRef.current) return;

        setIsGeocoding(false);
        if (details) {
          onChange(lat, lng, details);
          const parts = [details.address, details.city].filter(Boolean);
          if (parts.length > 0) {
            setDetectedAddressInfo(parts.join(", "));
          }
        }
      }, ADDRESS_LOOKUP_DELAY_MS);
    },
    [onChange, cancelAddressLookup],
  );

  // "Remove pin" (#241). It used to be "Reset to default", which pinned
  // central Cebu City and filled in that spot's address over the one the
  // landlord typed: a location they never chose, which still counted as
  // pinned. Now it takes the pin off and leaves Street Address and City
  // alone, and the form asks for a pin again before publishing.
  const removePin = () => {
    // Also drops a lookup still waiting or on its way for the old pin.
    cancelAddressLookup();
    setIsGeocoding(false);
    setDetectedAddressInfo(null);
    onClear();
  };

  // Handle marker drag end
  const handleDragEnd = useCallback(() => {
    const marker = markerRef.current;
    if (marker) {
      const latLng = marker.getLatLng();
      updateLocationWithReverseGeocode(latLng.lat, latLng.lng);
    }
  }, [updateLocationWithReverseGeocode]);

  // Handle OSM Nominatim address search (the lookup itself is shared with
  // Find a Place's "Near" box, in src/lib/nominatim.ts)
  const handleExecuteSearch = async () => {
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    setSearchError(null);
    setSearchResults([]);

    try {
      const places = await searchPlaces(searchQuery);
      if (places.length === 0) {
        setSearchError("No location results found for your query.");
      } else {
        setSearchResults(places);
      }
    } catch (err) {
      console.error("Geocoding error:", err);
      setSearchError(
        "Unable to search address right now. You can click directly on the map to pin your location.",
      );
    } finally {
      setIsSearching(false);
    }
  };

  const selectSearchResult = (result: PlaceResult) => {
    updateLocationWithReverseGeocode(result.lat, result.lng);
    setSearchResults([]);
  };

  return (
    <div className="space-y-3">
      {/* Address Search Bar - Replaced <form> with <div> to prevent nested form HTML errors */}
      <div className="relative">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleExecuteSearch();
                }
              }}
              aria-label="Search the map"
              placeholder="Street, barangay, city, or landmark"
              className="border-divider bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-ring min-h-[42px] w-full rounded-[7px] border py-2 pr-4 pl-10 text-sm font-medium focus-visible:outline-2"
            />
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
          </div>
          <button
            type="button"
            onClick={handleExecuteSearch}
            disabled={isSearching || !searchQuery.trim()}
            className="border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-lg border px-4 text-xs font-bold transition-colors focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSearching ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              "Search Map"
            )}
          </button>
        </div>

        {/* Search Results Dropdown */}
        {searchResults.length > 0 && (
          <div className="border-divider bg-surface absolute z-[1000] mt-1.5 w-full rounded-xl border p-2 shadow-xl">
            <p className="text-muted-foreground px-3 py-1.5 text-[10px] font-bold tracking-wider uppercase">
              Select Search Result
            </p>
            <div className="max-h-48 overflow-y-auto">
              {searchResults.map((res) => (
                <button
                  key={res.id}
                  type="button"
                  onClick={() => selectSearchResult(res)}
                  className="hover:bg-subtle flex w-full cursor-pointer items-start gap-2.5 rounded-lg p-2.5 text-left text-xs transition-colors"
                >
                  <MapPin className="text-primary mt-0.5 h-4 w-4 shrink-0" />
                  <span className="text-foreground line-clamp-2">
                    {res.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Search Error Notice */}
        {searchError && (
          <div className="text-danger mt-2 flex items-center gap-2 text-xs">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{searchError}</span>
          </div>
        )}
      </div>

      {/* Map Container — explicit height so Leaflet's 100%-tall canvas never collapses to 0px */}
      <div className="listing-location-map border-divider bg-subtle relative isolate z-0 h-[340px] w-full overflow-hidden rounded-xl border sm:h-[400px]">
        <div className="absolute inset-0">
          <MapContainer
            center={currentPos}
            zoom={hasValue ? 16 : 13}
            scrollWheelZoom={true}
            style={{ height: "100%", width: "100%" }}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            <MapRecenter pin={hasValue ? [latitude, longitude] : null} />
            <MapClickHandler onSelect={updateLocationWithReverseGeocode} />

            {hasValue && (
              <Marker
                position={[latitude, longitude]}
                draggable={true}
                icon={customIcon}
                ref={markerRef}
                eventHandlers={{
                  dragend: handleDragEnd,
                }}
              />
            )}
          </MapContainer>
        </div>

        {/* Map Instructions Badge Overlay */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-[400] rounded-xl bg-zinc-900/80 px-3 py-1.5 text-[11px] font-medium text-white shadow-md backdrop-blur-md">
          {hasValue
            ? "📍 Drag pin or click map to adjust property location"
            : "👆 Click anywhere on map to set property pin"}
        </div>
      </div>

      {/* Selected Coordinates & Reverse Geocode Status */}
      <div className="space-y-2">
        <div className="border-divider bg-background flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <MapPin
              className={`h-4 w-4 ${hasValue ? "text-primary" : "text-muted-foreground"}`}
            />
            {hasValue ? (
              <span className="text-foreground font-semibold">
                Pinned Location: {latitude.toFixed(5)}, {longitude.toFixed(5)}
              </span>
            ) : (
              <span className="text-muted-foreground">
                No location pinned yet. Search or click on the map above.
              </span>
            )}
          </div>

          {hasValue && (
            <button
              type="button"
              onClick={removePin}
              className="text-muted-foreground hover:text-foreground inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold transition-colors"
            >
              <MapPinOff className="h-3 w-3" />
              Remove pin
            </button>
          )}
        </div>

        {/* Reverse Geocode Auto-fill Status Banner */}
        {isGeocoding && (
          <div className="flex items-center gap-2 rounded-xl bg-purple-50 px-3 py-2 text-xs text-purple-700 dark:bg-purple-950/50 dark:text-purple-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-purple-600 dark:text-purple-400" />
            <span>Detecting street, barangay & city for auto-fill...</span>
          </div>
        )}

        {!isGeocoding && detectedAddressInfo && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              Auto-filled address fields: <strong>{detectedAddressInfo}</strong>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
