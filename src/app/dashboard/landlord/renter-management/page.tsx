import { redirect } from "next/navigation";
import SignedInOnly from "@/components/SignedInOnly";
import LandlordRentersView from "@/components/LandlordRentersView";
import VerificationBanner from "@/components/VerificationBanner";
import { loadLandlordStatus } from "@/lib/auth/landlord-status";
import { loadLandlordRenters } from "@/lib/renters/load-landlord-renters";
import { createClient } from "@/lib/supabase/server";

export default async function RenterManagementPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const [result, status] = await Promise.all([
    loadLandlordRenters(supabase, user.id),
    loadLandlordStatus(supabase, user.id),
  ]);

  const isUnverified = status !== null && status.verification !== "verified";

  return (
    <>
      <SignedInOnly />
      <LandlordRentersView
        tenants={result.tenants}
        interestedRenters={result.interestedRenters}
        loadError={!result.ok}
        isUnverified={isUnverified}
        verificationBanner={<VerificationBanner status={status} />}
      />
    </>
  );
}
