import Image from "next/image";
import { Building2 } from "lucide-react";
import FeaturedRentals from "@/components/FeaturedRentals";
import HomeActions from "@/components/HomeActions";
import SiteBrand from "@/components/SiteBrand";
import ThemeToggle from "@/components/ThemeToggle";
import { loadBrowsableListings } from "@/lib/public-listings";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createClient();
  const { data, error } = await loadBrowsableListings(supabase).limit(6);
  const listings = (data ?? []).map((listing) => ({
    id: listing.id,
    title: listing.title,
    address: listing.address,
    city: listing.city,
    cover: listing.cover_image || listing.images?.[0] || null,
    monthlyRent: listing.monthly_rent,
    availableRooms: listing.available_rooms,
  }));
  const featured = listings.find((listing) => listing.cover);

  return (
    <>
      <a
        href="#main"
        className="focus:bg-primary focus:text-primary-foreground sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <header className="border-brand-divider/55 bg-brand text-on-brand border-b">
        <div className="home-frame flex min-h-[65px] items-center justify-between gap-3">
          <SiteBrand square />
          <div className="flex items-center gap-2">
            <HomeActions placement="header" />
            <ThemeToggle className="border-brand-divider text-on-brand hover:bg-brand-hover focus-visible:outline-primary size-9 rounded-sm bg-transparent" />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex-1">
        <section
          aria-labelledby="hero-title"
          className="bg-brand text-on-brand"
        >
          <div className="home-frame grid items-center gap-[clamp(1.75rem,4vw,3.75rem)] py-[clamp(2.5rem,4.4vw,4.25rem)] min-[760px]:grid-cols-[1fr_0.97fr]">
            <div>
              <h1
                id="hero-title"
                className="text-[clamp(2.65rem,5.2vw,4.75rem)] leading-[1.02] font-bold tracking-[-0.045em]"
              >
                Find a boarding
                <br className="hidden lg:block" /> house{" "}
                <span className="text-primary">in Cebu.</span>
              </h1>
              <p className="text-on-brand-muted mt-5 text-[clamp(1.05rem,1.55vw,1.25rem)]">
                Browse rooms near school or work.
              </p>
              <HomeActions placement="hero" />
            </div>
            <div className="border-brand-divider bg-brand-hover relative grid aspect-[1.56] place-items-center overflow-hidden rounded-sm border">
              {featured?.cover ? (
                <Image
                  src={featured.cover}
                  alt={featured.title}
                  fill
                  preload
                  sizes="(min-width: 760px) 46vw, 92vw"
                  className="object-cover"
                />
              ) : (
                <Building2
                  aria-hidden="true"
                  className="text-on-brand-muted size-16"
                  strokeWidth={1.25}
                />
              )}
            </div>
          </div>
        </section>
        <FeaturedRentals listings={listings} loadFailed={Boolean(error)} />
      </main>
      <footer className="border-divider bg-surface border-t">
        <div className="home-frame text-muted-foreground flex min-h-16 flex-wrap items-center justify-between gap-2 py-3 text-sm">
          <span>Abangers</span>
          <span>Boarding house listings in Cebu</span>
        </div>
      </footer>
    </>
  );
}
