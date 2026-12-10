import Image from "next/image";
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
    description: listing.description,
    amenities: listing.amenities ?? [],
  }));

  return (
    <>
      <a
        href="#main"
        className="focus:bg-primary focus:text-primary-foreground sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <header className="border-brand-divider/55 bg-brand text-on-brand border-b">
        <div className="home-frame flex min-h-[65px] items-center justify-between gap-4 max-[520px]:min-h-[62px]">
          <SiteBrand square />
          <div className="flex items-center gap-2">
            <HomeActions placement="header" />
            <ThemeToggle className="border-brand-divider text-on-brand hover:bg-brand-hover hover:border-on-brand-muted focus-visible:outline-primary size-9 rounded-sm bg-transparent max-[520px]:size-11" />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex-1">
        <section
          aria-labelledby="hero-title"
          className="bg-brand text-on-brand"
        >
          <div className="home-frame grid items-center gap-[clamp(1.75rem,4vw,3.75rem)] py-[clamp(2.5rem,4.4vw,4.25rem)] max-[760px]:gap-6 max-[520px]:pt-8 max-[520px]:pb-[23px] min-[761px]:grid-cols-[minmax(0,1fr)_minmax(0,0.97fr)]">
            <div className="hero-enter">
              <h1
                id="hero-title"
                className="text-[clamp(2.7rem,5.2vw,4.75rem)] leading-[1.02] font-[750] tracking-[-0.045em] max-[760px]:text-[clamp(2.6rem,8.4vw,4rem)]"
              >
                Find a boarding
                <br className="min-[761px]:max-[1060px]:hidden" /> house{" "}
                <span className="text-primary">in Cebu.</span>
              </h1>
              <p className="text-on-brand-muted mt-5 text-[clamp(1.05rem,1.55vw,1.25rem)] max-[760px]:mt-[13px]">
                Browse rooms near school or work.
              </p>
              <HomeActions placement="hero" />
            </div>
            <figure className="border-brand-divider bg-accent relative aspect-[1.56] overflow-hidden rounded-sm border max-[760px]:aspect-[1.75]">
              <Image
                src="/images/homepage-room.jpg"
                alt="Wooden bunk beds beside a bright window"
                fill
                preload
                sizes="(min-width: 761px) 46vw, 92vw"
                className="object-cover"
              />
              <figcaption className="absolute bottom-2.5 left-2.5 rounded-[2px] bg-[#28203a] px-2 py-1 text-xs leading-[1.3] font-[650] text-[#fff9ff]">
                Sample room photo
              </figcaption>
            </figure>
          </div>
        </section>
        <FeaturedRentals listings={listings} loadFailed={Boolean(error)} />
      </main>
      <footer className="border-divider border-t">
        <div className="home-frame text-muted-foreground flex min-h-[61px] flex-wrap items-center justify-between gap-2 py-3 text-sm">
          <span>Abangers</span>
          <span>Boarding house listings in Cebu</span>
        </div>
      </footer>
    </>
  );
}
