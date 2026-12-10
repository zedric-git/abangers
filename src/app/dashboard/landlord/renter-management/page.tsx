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

  return (
    <>
      <SignedInOnly />
      <LandlordRentersView
        reservedRenters={result.reservedRenters}
        tenants={result.tenants}
        endedWithUnpaidBills={result.endedWithUnpaidBills}
        billSummary={result.billSummary}
        interestedRenters={result.interestedRenters}
        loadError={!result.ok}
        verificationBanner={<VerificationBanner status={status} />}
      />
    </>
  );
}
