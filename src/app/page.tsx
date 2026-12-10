import HomeShowcase from "@/components/HomeShowcase";
import { summarizePublicHomeStats } from "@/lib/home-stats";
import { loadBrowsableListings } from "@/lib/public-listings";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createClient();
  const { data, error } = await loadBrowsableListings(supabase);
  const stats = summarizePublicHomeStats(data, Boolean(error));

  return <HomeShowcase stats={stats} />;
}
