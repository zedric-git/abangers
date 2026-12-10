import { redirect } from "next/navigation";
import RenterVisitsView from "@/components/RenterVisitsView";
import { loadRenterVisits } from "@/lib/renter-visits";
import { createClient } from "@/lib/supabase/server";

export default async function RenterVisitsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const result = await loadRenterVisits(supabase, user.id);

  return (
    <RenterVisitsView initialVisits={result.visits} loadError={!result.ok} />
  );
}
