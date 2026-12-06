"use server";

import { createClient } from "@/lib/supabase/server";
import {
  availabilityStatusSchema,
  draftListingSchema,
  listingRowToFormValues,
  listingSchema,
  ListingInput,
} from "@/lib/validations/listing";
import {
  CANNOT_CREATE_LISTINGS_MESSAGE,
  checkCanCreateListings,
  isFixedOnProfilePage,
} from "@/lib/auth/can-create-listings";

export type ActionResult<T = unknown> =
  | { success: true; data: T }
  | {
      success: false;
      error: string;
      // Set by createListingAction when the landlord fixes this on their
      // Profile page (complete the profile, or verify the account), so the
      // listing form's error card can link there (#221).
      fixOnProfilePage?: boolean;
      // Set by publishListingAction when publishing an incomplete draft fails,
      // directing the landlord to the edit form to complete required fields (#277).
      needsEdit?: boolean;
    };

// Shown when an update, status change or delete matched no row: the
// listing was deleted (e.g. in another tab) or belongs to someone else
// (#231). RLS and the landlord_id filter make those look the same.
const LISTING_NOT_FOUND_MESSAGE =
  "This listing no longer exists, or it isn't yours. Go back to your listings and refresh the page.";

// Shown if the schema somehow fails without a message of its own.
const INVALID_LISTING_MESSAGE = "Please fill in all required fields correctly.";

/**
 * Server action to create a new property listing (S1-05.4).
 * Checks the landlord may post (complete profile + approved verification,
 * S1-15.3), re-validates the form input against listingSchema server-side,
 * and inserts the record with landlord_id set to the currently logged-in user.
 */
export async function createListingAction(
  rawInput: ListingInput,
): Promise<ActionResult<{ id: string }>> {
  try {
    const supabase = await createClient();

    // 1. Authenticate user
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        success: false,
        error: "Unauthorized. You must be logged in to create a listing.",
      };
    }

    // 2. Only landlords with a complete profile and an approved
    //    verification can post (S1-15.3). The database enforces this too
    //    (listings insert policy, migration 0012), but it only answers
    //    "permission denied"; checking first tells the landlord which step
    //    is missing.
    const permission = await checkCanCreateListings(supabase, user.id);
    if (!permission.ok) {
      return {
        success: false,
        error: permission.message,
        fixOnProfilePage: isFixedOnProfilePage(permission.reason),
      };
    }

    // 3. Validate input server-side with shared Zod schema
    //    safeParse, not parse: parse throws, and the catch below would
    //    show Zod's raw JSON. The first issue's message is a sentence the
    //    landlord can act on, as in the profile forms (#231).
    const validation = listingSchema.safeParse(rawInput);
    if (!validation.success) {
      return {
        success: false,
        error: validation.error.issues[0]?.message || INVALID_LISTING_MESSAGE,
      };
    }
    const validatedData = validation.data;
    if (validatedData.available_rooms <= 0) {
      validatedData.availability_status = "fully_occupied";
    }

    // 4. Insert into Supabase listings table with landlord_id set to authenticated user ID
    const { data, error: insertError } = await supabase
      .from("listings")
      .insert({
        ...validatedData,
        landlord_id: user.id,
      })
      .select("id")
      .single();

    if (insertError) {
      console.error("Database insert error:", insertError);
      // 42501 = the insert policy refused it. Step 2 normally catches that
      // first, so something changed in between (e.g. the profile was edited
      // in another tab); still show a message the landlord can act on.
      if (insertError.code === "42501") {
        return {
          success: false,
          error: CANNOT_CREATE_LISTINGS_MESSAGE,
          // The message sends them to the Profile page.
          fixOnProfilePage: true,
        };
      }
      return {
        success: false,
        error: insertError.message || "Failed to create listing in database.",
      };
    }

    return {
      success: true,
      data: { id: data.id },
    };
  } catch (err) {
    console.error("createListingAction error:", err);
    const errorMessage =
      err instanceof Error ? err.message : "An unexpected error occurred.";
    return {
      success: false,
      error: errorMessage,
    };
  }
}

/**
 * Server action to update an existing property listing.
 * Re-validates input server-side and updates the database record.
 * RLS ensures landlords can only update their own listings.
 */
export async function updateListingAction(
  id: string,
  rawInput: ListingInput,
): Promise<ActionResult<{ id: string }>> {
  try {
    const supabase = await createClient();

    // 1. Authenticate user
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        success: false,
        error: "Unauthorized. You must be logged in to update a listing.",
      };
    }

    // 2. Validate input server-side
    //    safeParse, not parse: parse throws, and the catch below would
    //    show Zod's raw JSON. The first issue's message is a sentence the
    //    landlord can act on, as in the profile forms (#231).
    const validation = listingSchema.safeParse(rawInput);
    if (!validation.success) {
      return {
        success: false,
        error: validation.error.issues[0]?.message || INVALID_LISTING_MESSAGE,
      };
    }
    const validatedData = validation.data;
    if (validatedData.available_rooms <= 0) {
      validatedData.availability_status = "fully_occupied";
    }

    // 3. Update listing record in Supabase
    const { data, error: updateError } = await supabase
      .from("listings")
      .update({
        ...validatedData,
      })
      .eq("id", id)
      .eq("landlord_id", user.id)
      .select("id")
      // maybeSingle, not single: no row back means the listing is gone or
      // isn't theirs, and single would turn that into PostgREST's raw
      // "JSON object requested, multiple (or no) rows returned".
      .maybeSingle();

    if (updateError) {
      console.error("Database update error:", updateError);
      return {
        success: false,
        error: updateError.message || "Failed to update listing in database.",
      };
    }

    if (!data) {
      return { success: false, error: LISTING_NOT_FOUND_MESSAGE };
    }

    return {
      success: true,
      data: { id: data.id },
    };
  } catch (err) {
    console.error("updateListingAction error:", err);
    const errorMessage =
      err instanceof Error ? err.message : "An unexpected error occurred.";
    return {
      success: false,
      error: errorMessage,
    };
  }
}

/**
 * Server action to delete an existing property listing (S1-11.2).
 * Authenticates user and deletes the record from Supabase listings table.
 * RLS ensures landlords can only delete their own listings.
 */
export async function deleteListingAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    const supabase = await createClient();

    // 1. Authenticate user
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        success: false,
        error: "Unauthorized. You must be logged in to delete a listing.",
      };
    }

    // 2. Delete listing from Supabase scoped to authenticated landlord_id
    //    .select("id") returns the deleted rows, so we can tell whether
    //    anything was actually deleted.
    const { data: deletedRows, error: deleteError } = await supabase
      .from("listings")
      .delete()
      .eq("id", id)
      .eq("landlord_id", user.id)
      .select("id");

    if (deleteError) {
      console.error("Database delete error:", deleteError);
      return {
        success: false,
        error: deleteError.message || "Failed to delete listing from database.",
      };
    }

    // Nothing deleted: it was already gone, or it isn't theirs. Saying
    // "deleted" here would be wrong (#231).
    if (deletedRows.length === 0) {
      return { success: false, error: LISTING_NOT_FOUND_MESSAGE };
    }

    return {
      success: true,
      data: { id },
    };
  } catch (err) {
    console.error("deleteListingAction error:", err);
    const errorMessage =
      err instanceof Error ? err.message : "An unexpected error occurred.";
    return {
      success: false,
      error: errorMessage,
    };
  }
}

/**
 * Server action for 1-click status toggle (S1-12.1).
 * Updates availability_status column without full form re-edit.
 * RLS ensures landlords can only update their own listings.
 */
export async function updateListingStatusAction(
  id: string,
  newStatus: string,
): Promise<ActionResult<{ id: string; availability_status: string }>> {
  try {
    const supabase = await createClient();

    // 1. Authenticate user
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        success: false,
        error: "Unauthorized. You must be logged in to update listing status.",
      };
    }

    // 2. Validate the status against the same list as the listing schema
    //    and the database's CHECK constraint. newStatus stays a plain
    //    string: a server action can be called with anything, so this
    //    runtime check is what actually keeps bad values out (#231).
    const status = availabilityStatusSchema.safeParse(newStatus);
    if (!status.success) {
      return {
        success: false,
        error:
          "That status isn't one we know. Choose Available, Almost Full or Fully Occupied.",
      };
    }

    // 3. Update status column in Supabase
    const { data, error: updateError } = await supabase
      .from("listings")
      .update({ availability_status: status.data })
      .eq("id", id)
      .eq("landlord_id", user.id)
      .select("id, availability_status")
      // No row back means the listing is gone or isn't theirs (see
      // updateListingAction).
      .maybeSingle();

    if (updateError) {
      console.error("Status update error:", updateError);
      return {
        success: false,
        error: updateError.message || "Failed to update status in database.",
      };
    }

    if (!data) {
      return { success: false, error: LISTING_NOT_FOUND_MESSAGE };
    }

    return {
      success: true,
      data: {
        id: data.id,
        availability_status: data.availability_status,
      },
    };
  } catch (err) {
    console.error("updateListingStatusAction error:", err);
    const errorMessage =
      err instanceof Error ? err.message : "An unexpected error occurred.";
    return {
      success: false,
      error: errorMessage,
    };
  }
}

/**
 * Server action to archive a listing (S3-11.2, #275, #277).
 * Filters strictly by visibility = 'published' so drafts cannot be archived.
 * RLS ensures landlords can only archive their own listings.
 */
export async function archiveListingAction(
  listingId: string,
): Promise<ActionResult<{ id: string; visibility: "archived" }>> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        success: false,
        error: "Unauthorized. You must be logged in to archive a listing.",
      };
    }

    // Filter strictly by visibility = 'published'. No row back means it
    // changed in the meantime or isn't published.
    const { data, error } = await supabase
      .from("listings")
      .update({ visibility: "archived" })
      .eq("id", listingId)
      .eq("landlord_id", user.id)
      .eq("visibility", "published")
      .select("id, visibility")
      .maybeSingle();

    if (error) {
      console.error("archiveListingAction error:", error);
      return {
        success: false,
        error: error.message || "Failed to archive listing.",
      };
    }

    if (!data) {
      return {
        success: false,
        error:
          "Only published listings can be archived, or this listing no longer exists.",
      };
    }

    return {
      success: true,
      data: { id: data.id, visibility: "archived" },
    };
  } catch (err) {
    console.error("archiveListingAction error:", err);
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "An unexpected error occurred.",
    };
  }
}

/**
 * Server action to restore an archived listing (S3-11.2, #275, #277).
 * Filters strictly by visibility = 'archived' so drafts cannot be published without check.
 * RLS ensures landlords can only restore their own listings.
 */
export async function restoreListingAction(
  listingId: string,
): Promise<ActionResult<{ id: string; visibility: "published" }>> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        success: false,
        error: "Unauthorized. You must be logged in to restore a listing.",
      };
    }

    // Filter strictly by visibility = 'archived'. No row back means it
    // changed in the meantime or isn't archived.
    const { data, error } = await supabase
      .from("listings")
      .update({ visibility: "published" })
      .eq("id", listingId)
      .eq("landlord_id", user.id)
      .eq("visibility", "archived")
      .select("id, visibility")
      .maybeSingle();

    if (error) {
      console.error("restoreListingAction error:", error);
      return {
        success: false,
        error: error.message || "Failed to restore listing.",
      };
    }

    if (!data) {
      return {
        success: false,
        error:
          "Only archived listings can be restored, or this listing no longer exists.",
      };
    }

    return {
      success: true,
      data: { id: data.id, visibility: "published" },
    };
  } catch (err) {
    console.error("restoreListingAction error:", err);
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "An unexpected error occurred.",
    };
  }
}

/**
 * Server action to save a listing as draft (S3-11.4, #251).
 * Validates input against draftListingSchema and creates or updates
 * with visibility = 'draft'.
 */
export async function saveDraftListingAction(
  rawInput: unknown,
  listingId?: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        success: false,
        error: "Unauthorized. You must be logged in to save a draft.",
      };
    }

    // Only landlords with complete profile and approved verification can save drafts
    const permission = await checkCanCreateListings(supabase, user.id);
    if (!permission.ok) {
      return {
        success: false,
        error: permission.message,
        fixOnProfilePage: isFixedOnProfilePage(permission.reason),
      };
    }

    const validation = draftListingSchema.safeParse(rawInput);
    if (!validation.success) {
      return {
        success: false,
        error: validation.error.issues[0]?.message || INVALID_LISTING_MESSAGE,
      };
    }

    const validatedData = validation.data;
    const resolvedAvailableRooms = validatedData.available_rooms ?? 0;
    if (resolvedAvailableRooms <= 0) {
      validatedData.availability_status = "fully_occupied";
    }

    if (listingId) {
      // Send null explicitly for emptied optional columns so clearing a field
      // (such as city, map pin, room count, or removing all photos) clears the
      // saved column in Postgres instead of leaving the previous value behind.
      const coverImage =
        validatedData.images.length > 0
          ? (validatedData.cover_image ?? null)
          : null;

      const { data, error: updateError } = await supabase
        .from("listings")
        .update({
          ...validatedData,
          city: validatedData.city ?? null,
          total_rooms: validatedData.total_rooms ?? null,
          available_rooms: validatedData.available_rooms ?? 0,
          property_type: validatedData.property_type ?? null,
          occupancy_type: validatedData.occupancy_type ?? null,
          allowed_gender: validatedData.allowed_gender ?? null,
          latitude: validatedData.latitude ?? null,
          longitude: validatedData.longitude ?? null,
          description: validatedData.description ?? null,
          house_rules: validatedData.house_rules ?? null,
          images: validatedData.images,
          cover_image: coverImage,
          visibility: "draft",
        })
        .eq("id", listingId)
        .eq("landlord_id", user.id)
        .eq("visibility", "draft")
        .select("id")
        .maybeSingle();

      if (updateError) {
        console.error("Database update draft error:", updateError);
        return {
          success: false,
          error: updateError.message || "Failed to update draft in database.",
        };
      }

      if (!data) {
        return { success: false, error: LISTING_NOT_FOUND_MESSAGE };
      }

      return {
        success: true,
        data: { id: data.id },
      };
    }

    const { data, error: insertError } = await supabase
      .from("listings")
      .insert({
        ...validatedData,
        landlord_id: user.id,
        visibility: "draft",
      })
      .select("id")
      .single();

    if (insertError) {
      console.error("Database insert draft error:", insertError);
      if (insertError.code === "42501") {
        return {
          success: false,
          error: CANNOT_CREATE_LISTINGS_MESSAGE,
          fixOnProfilePage: true,
        };
      }
      return {
        success: false,
        error: insertError.message || "Failed to create draft in database.",
      };
    }

    return {
      success: true,
      data: { id: data.id },
    };
  } catch (err) {
    console.error("saveDraftListingAction error:", err);
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "An unexpected error occurred.",
    };
  }
}

/**
 * Server action to publish a draft listing (#251, #277).
 * Validates against full listingSchema. If rawInput is passed, updates
 * with the new form values. If rawInput is not passed, validates the
 * existing draft from the database.
 */
export async function publishListingAction(
  listingId: string,
  rawInput?: unknown,
): Promise<ActionResult<{ id: string }>> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        success: false,
        error: "Unauthorized. You must be logged in to publish a listing.",
      };
    }

    if (rawInput !== undefined) {
      // Validating and publishing directly from the edit form
      const validation = listingSchema.safeParse(rawInput);
      if (!validation.success) {
        return {
          success: false,
          error: validation.error.issues[0]?.message || INVALID_LISTING_MESSAGE,
          needsEdit: true,
        };
      }

      const validatedData = validation.data;
      if (validatedData.available_rooms <= 0) {
        validatedData.availability_status = "fully_occupied";
      }

      const { data, error: updateError } = await supabase
        .from("listings")
        .update({
          ...validatedData,
          visibility: "published",
        })
        .eq("id", listingId)
        .eq("landlord_id", user.id)
        .eq("visibility", "draft")
        .select("id")
        .maybeSingle();

      if (updateError) {
        console.error("publishListingAction update error:", updateError);
        return {
          success: false,
          error: updateError.message || "Failed to publish listing.",
        };
      }

      if (!data) {
        return { success: false, error: LISTING_NOT_FOUND_MESSAGE };
      }

      return {
        success: true,
        data: { id: data.id },
      };
    }

    // 1-click Publish from the listing card: read draft from DB and validate
    const { data: listing, error: readError } = await supabase
      .from("listings")
      .select("*")
      .eq("id", listingId)
      .eq("landlord_id", user.id)
      .eq("visibility", "draft")
      .maybeSingle();

    if (readError) {
      console.error("publishListingAction read error:", readError);
      return {
        success: false,
        error: readError.message || "Failed to load draft listing.",
      };
    }

    if (!listing) {
      return {
        success: false,
        error: "Draft listing not found or is no longer a draft.",
      };
    }

    const formValues = listingRowToFormValues(listing);
    const validation = listingSchema.safeParse(formValues);
    if (!validation.success) {
      const issue = validation.error.issues[0]?.message;
      return {
        success: false,
        error:
          issue ||
          "This draft is missing required fields. Please edit the draft before publishing.",
        needsEdit: true,
      };
    }

    // Match the form's publish path: a listing with 0 rooms free must never
    // go live as Available on Find a Place.
    const publishUpdate: {
      visibility: "published";
      availability_status?: "fully_occupied";
    } = {
      visibility: "published",
    };
    if (validation.data.available_rooms <= 0) {
      publishUpdate.availability_status = "fully_occupied";
    }

    const { data: updated, error: publishError } = await supabase
      .from("listings")
      .update(publishUpdate)
      .eq("id", listingId)
      .eq("landlord_id", user.id)
      .eq("visibility", "draft")
      .select("id")
      .maybeSingle();

    if (publishError) {
      console.error("publishListingAction publish error:", publishError);
      return {
        success: false,
        error: publishError.message || "Failed to publish listing.",
      };
    }

    if (!updated) {
      return {
        success: false,
        error:
          "Listing could not be published. It may have already been updated.",
      };
    }

    return {
      success: true,
      data: { id: updated.id },
    };
  } catch (err) {
    console.error("publishListingAction error:", err);
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "An unexpected error occurred.",
    };
  }
}
