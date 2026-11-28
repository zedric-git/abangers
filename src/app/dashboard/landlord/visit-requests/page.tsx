import { redirect } from "next/navigation";
import LandlordVisitRequestsView from "@/components/LandlordVisitRequestsView";
import VerificationBanner from "@/components/VerificationBanner";
import { loadLandlordStatus } from "@/lib/auth/landlord-status";
import { createClient } from "@/lib/supabase/server";
import { loadLandlordVisitRequests } from "@/lib/visit-requests";

export default async function VisitRequestsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const [result, status] = await Promise.all([
    loadLandlordVisitRequests(supabase, user.id),
    loadLandlordStatus(supabase, user.id),
  ]);

  const isVerified = status?.verification === "verified";

  return (
    <div className="w-full space-y-6">
      <VerificationBanner status={status} />
      <LandlordVisitRequestsView
        initialRequests={result.requests}
        loadError={!result.ok}
        isVerified={isVerified}
      />
    </div>
  );
}
