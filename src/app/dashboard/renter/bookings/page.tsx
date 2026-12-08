import { redirect } from "next/navigation";
import RenterBookingsView from "@/components/RenterBookingsView";
import { loadRenterBookings } from "@/lib/renter-bookings";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function RenterBookingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const result = await loadRenterBookings(supabase, user.id);

  return (
    <RenterBookingsView
      initialBookings={result.bookings}
      loadError={!result.ok}
    />
  );
}
