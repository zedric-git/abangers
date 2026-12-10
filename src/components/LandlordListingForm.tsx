"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Loader2, AlertCircle, Eye, Check } from "lucide-react";
import {
  draftListingSchema,
  listingSchema,
  ListingInput,
  PROPERTY_TYPES,
  OCCUPANCY_TYPES,
  GENDER_POLICIES,
  type PropertyType,
  type OccupancyType,
  type GenderPolicy,
} from "@/lib/validations/listing";
import type { ListingVisibility } from "@/types/listing";
import ImageUploader from "@/components/ImageUploader";
import ListingDetailView from "@/components/ListingDetailView";
import ListingSaveErrorModal, {
  type ListingSaveError,
} from "@/components/ListingSaveErrorModal";
import { LocationPicker } from "@/components/map";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createListingAction,
  updateListingAction,
  saveDraftListingAction,
  publishListingAction,
} from "@/app/dashboard/landlord/listings/actions";
import {
  parseHouseRules,
  formatHouseRules,
  STANDARD_HOUSE_RULES,
} from "@/lib/house-rules";

import {
  AMENITIES_OPTIONS,
  UTILITIES_OPTIONS,
  ROOM_FEATURES_OPTIONS,
  BATHROOM_FEATURES_OPTIONS,
  KITCHEN_FEATURES_OPTIONS,
  LAUNDRY_FEATURES_OPTIONS,
  SAFETY_FEATURES_OPTIONS,
} from "@/lib/listing-features";

// 5 House Rules pills from prototype specification
const HOUSE_RULES_PILLS = STANDARD_HOUSE_RULES;

/** Parse combined contact info into separate name and phone */
function parseContactInfo(
  contactInfo?: string,
  defaultName?: string,
  defaultPhone?: string,
) {
  if (!contactInfo || contactInfo.trim() === "") {
    return {
      name: defaultName || "",
      phone: defaultPhone || "",
    };
  }
  const pipeParts = contactInfo.split("|").map((s) => s.trim());
  if (pipeParts.length >= 2) {
    return { name: pipeParts[0], phone: pipeParts.slice(1).join(" | ") };
  }
  const dashParts = contactInfo.split(" - ").map((s) => s.trim());
  if (dashParts.length >= 2) {
    return { name: dashParts[0], phone: dashParts.slice(1).join(" - ") };
  }
  const parenMatch = contactInfo.match(/^(.*?)\s*\((.*?)\)$/);
  if (parenMatch) {
    return { name: parenMatch[1].trim(), phone: parenMatch[2].trim() };
  }
  if (/^(\+?63|0)9\d{9}$/.test(contactInfo.replace(/[\s-]/g, ""))) {
    return { name: defaultName || "", phone: contactInfo };
  }
  return { name: contactInfo, phone: defaultPhone || "" };
}

interface LandlordListingFormProps {
  initialValues?: Partial<ListingInput>;
  listingId?: string;
  isEditing?: boolean;
  initialVisibility?: ListingVisibility;
  defaultContactName?: string;
  defaultContactPhone?: string;
}

export default function LandlordListingForm({
  initialValues,
  listingId,
  isEditing = false,
  initialVisibility = "published",
  defaultContactName,
  defaultContactPhone,
}: LandlordListingFormProps) {
  const router = useRouter();
  const [step, setStep] = useState<"form" | "preview">("form");
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const isDraft = initialVisibility === "draft";
  // Why Publish / Save failed, shown in ListingSaveErrorModal (#221).
  const [saveError, setSaveError] = useState<ListingSaveError | null>(null);
  // The Publish / Save button, which gets the focus back when the card closes.
  const saveButtonRef = useRef<HTMLButtonElement>(null);

  // Split contact person name and phone
  const initialContact = parseContactInfo(
    initialValues?.contact_info,
    defaultContactName,
    defaultContactPhone,
  );
  const [contactName, setContactName] = useState(initialContact.name);
  const [contactPhone, setContactPhone] = useState(initialContact.phone);

  const initialParsedRules = parseHouseRules(initialValues?.house_rules);
  const [selectedRules, setSelectedRules] = useState<string[]>(
    initialParsedRules.rules,
  );
  const [customNotes, setCustomNotes] = useState<string>(
    initialParsedRules.notes,
  );

  const initialCombinedContact =
    initialValues?.contact_info ||
    (initialContact.name && initialContact.phone
      ? `${initialContact.name} | ${initialContact.phone}`
      : initialContact.name || initialContact.phone || "");

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(listingSchema),
    defaultValues: {
      title: initialValues?.title || "",
      address: initialValues?.address || "",
      city: initialValues?.city || "",
      // `??`, not `||`: a saved 0 (e.g. no rooms left) must stay 0. Only a
      // value that isn't there at all (a new listing) gets the default.
      monthly_rent: initialValues?.monthly_rent ?? 3000,
      total_rooms: initialValues?.total_rooms ?? 1,
      available_rooms: initialValues?.available_rooms ?? 1,
      property_type: initialValues?.property_type || "Boarding House",
      occupancy_type: initialValues?.occupancy_type || "Bedspace",
      allowed_gender: initialValues?.allowed_gender || "Any / Co-ed",
      amenities: initialValues?.amenities || [],
      utilities: initialValues?.utilities || [],
      room_features: initialValues?.room_features || [],
      bathroom_features: initialValues?.bathroom_features || [],
      kitchen_features: initialValues?.kitchen_features || [],
      laundry_features: initialValues?.laundry_features || [],
      safety_features: initialValues?.safety_features || [],
      description: initialValues?.description || "",
      house_rules: initialValues?.house_rules || "",
      contact_info: initialCombinedContact,
      availability_status: initialValues?.availability_status || "available",
      images: initialValues?.images || [],
      cover_image: initialValues?.cover_image || "",
      latitude:
        initialValues?.latitude != null ? initialValues.latitude : undefined,
      longitude:
        initialValues?.longitude != null ? initialValues.longitude : undefined,
    },
  });

  const selectedAmenities = useWatch({ control, name: "amenities" }) || [];
  const selectedUtilities = useWatch({ control, name: "utilities" }) || [];
  const selectedRoomFeatures =
    useWatch({ control, name: "room_features" }) || [];
  const selectedBathroomFeatures =
    useWatch({ control, name: "bathroom_features" }) || [];
  const selectedKitchenFeatures =
    useWatch({ control, name: "kitchen_features" }) || [];
  const selectedLaundryFeatures =
    useWatch({ control, name: "laundry_features" }) || [];
  const selectedSafety = useWatch({ control, name: "safety_features" }) || [];
  const uploadedImages = useWatch({ control, name: "images" }) || [];
  const activeCoverImage = useWatch({ control, name: "cover_image" }) || "";
  const latitude = useWatch({ control, name: "latitude" });
  const longitude = useWatch({ control, name: "longitude" });
  const propertyTypeValue = useWatch({ control, name: "property_type" });
  const occupancyTypeValue = useWatch({ control, name: "occupancy_type" });
  const allowedGenderValue = useWatch({ control, name: "allowed_gender" });
  const availabilityStatusValue = useWatch({
    control,
    name: "availability_status",
  });

  const updateContactInfo = (name: string, phone: string) => {
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    let combined = "";
    if (trimmedName && trimmedPhone) {
      combined = `${trimmedName} | ${trimmedPhone}`;
    } else {
      combined = trimmedName || trimmedPhone;
    }
    setValue("contact_info", combined, { shouldValidate: true });
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newName = e.target.value;
    setContactName(newName);
    updateContactInfo(newName, contactPhone);
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newPhone = e.target.value;
    setContactPhone(newPhone);
    updateContactInfo(contactName, newPhone);
  };

  const handleToggleArrayItem = (
    fieldName:
      | "amenities"
      | "utilities"
      | "room_features"
      | "bathroom_features"
      | "kitchen_features"
      | "laundry_features"
      | "safety_features",
    item: string,
  ) => {
    const currentList = getValues(fieldName) || [];
    if (currentList.includes(item)) {
      setValue(
        fieldName,
        currentList.filter((i) => i !== item),
        { shouldValidate: true },
      );
    } else {
      setValue(fieldName, [...currentList, item], { shouldValidate: true });
    }
  };

  const toggleHouseRule = (rule: string) => {
    const nextRules = selectedRules.includes(rule)
      ? selectedRules.filter((r) => r !== rule)
      : [...selectedRules, rule];
    setSelectedRules(nextRules);
    setValue("house_rules", formatHouseRules(nextRules, customNotes), {
      shouldValidate: true,
    });
  };

  const handleCustomNotesChange = (
    e: React.ChangeEvent<HTMLTextAreaElement>,
  ) => {
    const nextNotes = e.target.value;
    setCustomNotes(nextNotes);
    setValue("house_rules", formatHouseRules(selectedRules, nextNotes), {
      shouldValidate: true,
    });
  };

  const isRuleActive = (rule: string) => selectedRules.includes(rule);

  // Switches between the form and the preview, and starts the new step at
  // the top of the page (#223).
  const showStep = (nextStep: "form" | "preview") => {
    // flushSync puts the new step on the page right away. Without it, React
    // re-renders only after this function returns, so the scroll below
    // would happen on the step we're leaving.
    flushSync(() => setStep(nextStep));

    // The landlord dashboard scrolls inside its <main>, not the window: the
    // layout (src/app/dashboard/landlord/layout.tsx) is h-dvh with
    // overflow-hidden since #161, so window.scrollTo does nothing here.
    // That <main> is the only one on dashboard pages. (A ref on this form +
    // closest("main") would also find it, but the react-hooks/refs lint rule
    // rejects reading a ref here: handlePreviewSubmit is passed to
    // handleSubmit during render.)
    // "instant", not "smooth": the whole step is new, so there's nothing to
    // animate past.
    document.querySelector("main")?.scrollTo({ top: 0, behavior: "instant" });
  };

  const handlePreviewSubmit = () => {
    showStep("preview");
  };

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    try {
      const currentValues = getValues();
      const validation = draftListingSchema.safeParse(currentValues);
      if (!validation.success) {
        setSaveError({
          title: "Couldn't save your draft",
          message:
            validation.error.issues[0]?.message ||
            "Please fill in all baseline required fields (title, rent, address, contact info) to save a draft.",
          fixOnProfilePage: false,
        });
        return;
      }

      const res = await saveDraftListingAction(validation.data, listingId);
      if (res.success) {
        router.push("/dashboard/landlord/listings");
        router.refresh();
      } else {
        setSaveError({
          title: "Couldn't save your draft",
          message: res.error,
          fixOnProfilePage: res.fixOnProfilePage ?? false,
        });
      }
    } catch (err) {
      console.error("Save draft error:", err);
      setSaveError({
        title: "Couldn't save your draft",
        message: err instanceof Error ? err.message : "Failed to save draft.",
        fixOnProfilePage: false,
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSave = async (data: ListingInput) => {
    setSubmitting(true);

    if (data.available_rooms <= 0) {
      data.availability_status = "fully_occupied";
    }

    try {
      let res;
      if (isEditing && listingId) {
        if (isDraft) {
          // PM note: opening a draft in Edit and pressing the form's main button
          // saves values and publishes via publishListingAction.
          res = await publishListingAction(listingId, data);
        } else {
          res = await updateListingAction(listingId, data);
        }
      } else {
        res = await createListingAction(data);
      }

      if (res.success) {
        router.push("/dashboard/landlord/listings");
        router.refresh();
      } else {
        // Shown in a card over the page, and we stay on the preview:
        // closing the card puts the landlord back next to Edit Listing
        // and Publish (#221).
        setSaveError({
          title:
            isEditing && isDraft ? "Couldn't publish your listing" : undefined,
          message: res.error,
          fixOnProfilePage: res.fixOnProfilePage ?? false,
        });
      }
    } catch (err) {
      console.error("Form submit error:", err);
      setSaveError({
        title:
          isEditing && isDraft ? "Couldn't publish your listing" : undefined,
        message: err instanceof Error ? err.message : "Failed to save listing.",
        fixOnProfilePage: false,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "border-divider bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-ring mt-1.5 min-h-[42px] w-full rounded-[7px] border px-3 py-2 text-sm font-medium focus-visible:outline-2 pointer-coarse:text-base";
  const labelClass = "text-foreground block text-[0.82rem] font-semibold";
  const secondaryBtnClass =
    "border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-3.5 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 disabled:opacity-50 pointer-coarse:min-h-11";
  const primaryBtnClass =
    "border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 disabled:opacity-50 pointer-coarse:min-h-11";

  const featureSections = [
    {
      field: "utilities" as const,
      label: "Utilities",
      options: UTILITIES_OPTIONS,
      selected: selectedUtilities,
    },
    {
      field: "room_features" as const,
      label: "Room features",
      options: ROOM_FEATURES_OPTIONS,
      selected: selectedRoomFeatures,
    },
    {
      field: "bathroom_features" as const,
      label: "Bathroom",
      options: BATHROOM_FEATURES_OPTIONS,
      selected: selectedBathroomFeatures,
    },
    {
      field: "kitchen_features" as const,
      label: "Kitchen",
      options: KITCHEN_FEATURES_OPTIONS,
      selected: selectedKitchenFeatures,
    },
    {
      field: "laundry_features" as const,
      label: "Laundry",
      options: LAUNDRY_FEATURES_OPTIONS,
      selected: selectedLaundryFeatures,
    },
    {
      field: "safety_features" as const,
      label: "Safety & security",
      options: SAFETY_FEATURES_OPTIONS,
      selected: selectedSafety,
    },
    {
      field: "amenities" as const,
      label: "Parking & property",
      options: AMENITIES_OPTIONS,
      selected: selectedAmenities,
    },
  ];

  return (
    <div className="space-y-4">
      {step === "form" && (
        <header className="space-y-2">
          <Link
            href={
              isEditing && listingId
                ? `/dashboard/landlord/listings/${listingId}`
                : "/dashboard/landlord"
            }
            className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-2 text-[0.83rem] font-semibold hover:underline"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {isEditing ? "Back to listing" : "Back to my listings"}
          </Link>
          <div>
            <h1 className="text-[2.05rem] leading-[1.13] font-bold tracking-[-0.04em] sm:text-[2.625rem]">
              {isEditing ? "Edit listing" : "Add listing"}
            </h1>
            <p className="text-muted-foreground mt-2 text-[0.9375rem]">
              Add the details renters need to decide whether to visit.
            </p>
          </div>
        </header>
      )}

      {/* Publish / Save Error Card */}
      <ListingSaveErrorModal
        error={saveError}
        isEditing={isEditing}
        onClose={() => setSaveError(null)}
        returnFocusRef={saveButtonRef}
      />

      {/* STEP 2: PREVIEW MODE */}
      {step === "preview" ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => showStep("form")}
            className="text-muted-foreground hover:text-foreground inline-flex w-fit cursor-pointer items-center gap-2 text-[0.83rem] font-semibold hover:underline"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to editing
          </button>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-[2.05rem] leading-[1.13] font-bold tracking-[-0.04em] sm:text-[2.625rem]">
                Preview listing
              </h1>
              <p className="text-muted-foreground mt-1 text-sm">
                {[getValues("title"), getValues("address"), getValues("city")]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(!isEditing || isDraft) && (
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  disabled={savingDraft || submitting}
                  className={secondaryBtnClass}
                >
                  {savingDraft ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Saving draft…
                    </>
                  ) : (
                    "Save draft"
                  )}
                </button>
              )}
              <button
                ref={saveButtonRef}
                type="button"
                onClick={() => handleSave(getValues() as ListingInput)}
                disabled={submitting}
                className={primaryBtnClass}
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    {isEditing
                      ? isDraft
                        ? "Publishing…"
                        : "Saving…"
                      : "Publishing…"}
                  </>
                ) : (
                  <>
                    <Check className="size-4" aria-hidden="true" />
                    {isEditing
                      ? isDraft
                        ? "Publish listing"
                        : "Save changes"
                      : "Publish listing"}
                  </>
                )}
              </button>
            </div>
          </div>
          <ListingDetailView
            listing={getValues() as ListingInput}
            audience="landlord"
          />
        </div>
      ) : (
        /* STEP 1: FORM MODE */
        <form
          onSubmit={handleSubmit(handlePreviewSubmit)}
          className="grid gap-3.5"
        >
          {/* Section 1: Property & location */}
          <section className="listing-property-section border-divider bg-surface grid gap-4 rounded-xl border p-5">
            <h2 className="text-[1.35rem] leading-[1.13] font-bold tracking-[-0.024em]">
              Property &amp; location
            </h2>
            <div className="listing-property-fields grid gap-3">
              <div className="min-w-0">
                <label htmlFor="listing-title" className={labelClass}>
                  Listing title
                </label>
                <input
                  id="listing-title"
                  type="text"
                  {...register("title")}
                  placeholder="e.g. Santos Boarding House"
                  className={inputClass}
                />
                {errors.title && (
                  <p className="text-danger mt-1 text-xs">
                    {errors.title.message}
                  </p>
                )}
              </div>

              <div className="min-w-0">
                <label htmlFor="listing-address" className={labelClass}>
                  Street or neighborhood
                </label>
                <input
                  id="listing-address"
                  type="text"
                  {...register("address")}
                  placeholder="e.g. Talamban"
                  className={inputClass}
                />
                {errors.address && (
                  <p className="text-danger mt-1 text-xs">
                    {errors.address.message}
                  </p>
                )}
              </div>

              <div className="min-w-0">
                <label htmlFor="listing-city" className={labelClass}>
                  City
                </label>
                <input
                  id="listing-city"
                  type="text"
                  {...register("city")}
                  placeholder="e.g. Cebu City"
                  className={inputClass}
                />
                {errors.city && (
                  <p className="text-danger mt-1 text-xs">
                    {errors.city.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid min-w-0 gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className={labelClass}>Map location</span>
                <span className="text-muted-foreground text-xs">
                  Search or click the map to pin your exact property location.
                </span>
              </div>
              <div className="min-w-0">
                <LocationPicker
                  latitude={latitude}
                  longitude={longitude}
                  onChange={(lat, lng, addressDetails) => {
                    setValue("latitude", lat, { shouldValidate: true });
                    setValue("longitude", lng, { shouldValidate: true });
                    if (addressDetails) {
                      if (addressDetails.address) {
                        setValue("address", addressDetails.address, {
                          shouldValidate: true,
                        });
                      }
                      if (addressDetails.city) {
                        setValue("city", addressDetails.city, {
                          shouldValidate: true,
                        });
                      }
                    }
                  }}
                  onClear={() => {
                    setValue("latitude", undefined as unknown as number);
                    setValue("longitude", undefined as unknown as number);
                  }}
                />
                {(errors.latitude || errors.longitude) && (
                  <p className="text-danger mt-2 flex items-center gap-1.5 text-xs font-semibold">
                    <AlertCircle className="size-4 shrink-0" />
                    {errors.latitude?.message || errors.longitude?.message}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Section 2: Rent & rooms */}
          <section className="border-divider bg-surface grid gap-3.5 rounded-xl border p-5">
            <h2 className="text-[1.35rem] leading-[1.13] font-bold tracking-[-0.024em]">
              Rent &amp; rooms
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Property type</label>
                <Select
                  value={propertyTypeValue}
                  onValueChange={(val) =>
                    setValue("property_type", val as PropertyType, {
                      shouldValidate: true,
                    })
                  }
                >
                  <SelectTrigger className="bg-background mt-1.5 min-h-[42px]">
                    <SelectValue placeholder="Select property type" />
                  </SelectTrigger>
                  <SelectContent>
                    {PROPERTY_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className={labelClass}>Occupancy type</label>
                <Select
                  value={occupancyTypeValue}
                  onValueChange={(val) =>
                    setValue("occupancy_type", val as OccupancyType, {
                      shouldValidate: true,
                    })
                  }
                >
                  <SelectTrigger className="bg-background mt-1.5 min-h-[42px]">
                    <SelectValue placeholder="Select occupancy type" />
                  </SelectTrigger>
                  <SelectContent>
                    {OCCUPANCY_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className={labelClass}>Gender preference</label>
                <Select
                  value={allowedGenderValue}
                  onValueChange={(val) =>
                    setValue("allowed_gender", val as GenderPolicy, {
                      shouldValidate: true,
                    })
                  }
                >
                  <SelectTrigger className="bg-background mt-1.5 min-h-[42px]">
                    <SelectValue placeholder="Select gender preference" />
                  </SelectTrigger>
                  <SelectContent>
                    {GENDER_POLICIES.map((policy) => (
                      <SelectItem key={policy} value={policy}>
                        {policy}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className={labelClass}>Monthly rent (₱)</label>
                <input
                  type="number"
                  {...register("monthly_rent")}
                  placeholder="3000"
                  className={inputClass + " tabular-nums"}
                />
                {errors.monthly_rent && (
                  <p className="text-danger mt-1 text-xs">
                    {errors.monthly_rent.message}
                  </p>
                )}
              </div>

              <div>
                <label className={labelClass}>Total rooms</label>
                <input
                  type="number"
                  {...register("total_rooms", {
                    deps: "available_rooms",
                  })}
                  placeholder="1"
                  className={inputClass + " tabular-nums"}
                />
                {errors.total_rooms && (
                  <p className="text-danger mt-1 text-xs">
                    {errors.total_rooms.message}
                  </p>
                )}
              </div>

              <div>
                <label className={labelClass}>Available rooms</label>
                <input
                  type="number"
                  {...register("available_rooms", {
                    onChange: (e) => {
                      const val = Number(e.target.value);
                      if (val <= 0) {
                        setValue("availability_status", "fully_occupied", {
                          shouldValidate: true,
                        });
                      }
                    },
                  })}
                  placeholder="1"
                  className={inputClass + " tabular-nums"}
                />
                {errors.available_rooms && (
                  <p className="text-danger mt-1 text-xs">
                    {errors.available_rooms.message}
                  </p>
                )}
              </div>

              <div>
                <label className={labelClass}>Availability status</label>
                <Select
                  value={availabilityStatusValue}
                  onValueChange={(val) =>
                    setValue(
                      "availability_status",
                      val as "available" | "almost_full" | "fully_occupied",
                      { shouldValidate: true },
                    )
                  }
                >
                  <SelectTrigger className="bg-background mt-1.5 min-h-[42px]">
                    <SelectValue placeholder="Select availability status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="available">Available</SelectItem>
                    <SelectItem value="almost_full">Almost full</SelectItem>
                    <SelectItem value="fully_occupied">
                      Fully occupied
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </section>

          {/* Section 3: Features & house rules */}
          <section className="border-divider bg-surface grid gap-3.5 rounded-xl border p-5">
            <h2 className="text-[1.35rem] leading-[1.13] font-bold tracking-[-0.024em]">
              Features &amp; house rules
            </h2>

            <div className="divide-divider divide-y">
              {featureSections.map(({ field, label, options, selected }) => (
                <details
                  key={field}
                  open={selected.length > 0}
                  className="py-2.5 first:pt-0 last:pb-0"
                >
                  <summary className="cursor-pointer text-sm font-semibold">
                    {label}
                    {selected.length > 0 && (
                      <span className="text-muted-foreground ml-1.5 text-xs font-normal tabular-nums">
                        ({selected.length})
                      </span>
                    )}
                  </summary>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 pb-0.5">
                    {options.map((item) => {
                      const active = selected.includes(item);
                      return (
                        <label
                          key={item}
                          className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-[0.82rem]"
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => handleToggleArrayItem(field, item)}
                            className="size-4 accent-purple-700 dark:accent-purple-400"
                          />
                          <span>{item}</span>
                        </label>
                      );
                    })}
                  </div>
                </details>
              ))}
            </div>

            <div className="border-divider border-t pt-3">
              <h3 className="text-base font-bold tracking-[-0.012em]">
                House rules
              </h3>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2">
                {HOUSE_RULES_PILLS.map((rule) => (
                  <label
                    key={rule}
                    className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-[0.82rem]"
                  >
                    <input
                      type="checkbox"
                      checked={isRuleActive(rule)}
                      onChange={() => toggleHouseRule(rule)}
                      className="size-4 accent-purple-700 dark:accent-purple-400"
                    />
                    <span>{rule}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className={labelClass}>Additional guidelines</label>
              <textarea
                rows={3}
                value={customNotes}
                onChange={handleCustomNotesChange}
                placeholder="e.g. Visitors allowed until 9 PM only, no smoking inside the rooms."
                className={inputClass + " min-h-[92px] resize-y"}
              />
            </div>
          </section>

          {/* Section 4: Listing photos */}
          <section className="border-divider bg-surface grid gap-3 rounded-xl border p-5">
            <h2 className="text-[1.35rem] leading-[1.13] font-bold tracking-[-0.024em]">
              Listing photos
            </h2>
            <p className="text-muted-foreground text-sm">
              Choose a cover photo for the listing card.
            </p>

            <div>
              <ImageUploader
                images={uploadedImages}
                coverImage={activeCoverImage}
                onImagesChange={(images: string[], coverImage?: string) => {
                  setValue("images", images, { shouldValidate: true });
                  if (coverImage) {
                    setValue("cover_image", coverImage, {
                      shouldValidate: true,
                    });
                  }
                }}
              />
              {errors.images && (
                <p className="text-danger mt-2 text-xs">
                  {errors.images.message}
                </p>
              )}
              {errors.cover_image && (
                <p className="text-danger mt-1 text-xs">
                  {errors.cover_image.message}
                </p>
              )}
            </div>
          </section>

          {/* Section 5: Description & contact */}
          <section className="border-divider bg-surface grid gap-3.5 rounded-xl border p-5">
            <h2 className="text-[1.35rem] leading-[1.13] font-bold tracking-[-0.024em]">
              Description &amp; contact
            </h2>

            <div>
              <label className={labelClass}>Description</label>
              <textarea
                rows={4}
                {...register("description")}
                placeholder="Describe the atmosphere, nearby landmarks, curfew, environment…"
                className={inputClass + " min-h-[92px] resize-y"}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Contact person</label>
                <input
                  type="text"
                  value={contactName}
                  onChange={handleNameChange}
                  placeholder="e.g. Maria Santos"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Contact number</label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={contactPhone}
                  onChange={handlePhoneChange}
                  placeholder="e.g. 09171234567"
                  className={inputClass}
                />
              </div>
            </div>

            {errors.contact_info && (
              <p className="text-danger text-xs">
                {errors.contact_info.message}
              </p>
            )}
          </section>

          {/* Bottom Form Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Link
              href={
                isEditing && listingId
                  ? `/dashboard/landlord/listings/${listingId}`
                  : "/dashboard/landlord"
              }
              className={secondaryBtnClass}
            >
              Cancel
            </Link>
            {(!isEditing || isDraft) && (
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={savingDraft || submitting}
                className={secondaryBtnClass}
              >
                {savingDraft ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Saving draft…
                  </>
                ) : (
                  "Save draft"
                )}
              </button>
            )}
            <button type="submit" className={primaryBtnClass}>
              <Eye className="size-4" aria-hidden="true" />
              Preview listing
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
