import RenterProfileForm from "@/components/RenterProfileForm";
import SignedInOnly from "@/components/SignedInOnly";
import { resolveSafeNextPath } from "@/lib/auth/safe-next-path";

interface RenterProfileSetupPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function RenterProfileSetupPage({
  searchParams,
}: RenterProfileSetupPageProps) {
  const params = await searchParams;
  const nextPath = resolveSafeNextPath(params.next, "/dashboard/renter");

  return (
    <div className="bg-background flex min-h-screen flex-col items-center justify-center p-4 sm:p-6">
      {/* Signed out → home (#252) */}
      <SignedInOnly />
      <RenterProfileForm nextPath={nextPath} />
    </div>
  );
}
