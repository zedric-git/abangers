import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import type { ReviewPhoto } from "@/lib/auth/review-verification";
import { reviewPhotoLabel } from "@/lib/admin-review-view";

interface VerificationReviewPhotosProps {
  /** With their short-lived signed links (loadSubmissionForReview). */
  photos: ReviewPhoto[];
  /** For the labels: a passport has only its photo page. */
  idType: string;
  /** For the alt text; null when the profile has none. */
  landlordName: string | null;
  /** How long the links work (signedLinksNote). */
  note: string;
}

/**
 * The ID photos and selfie on the admin's review page (S2-11.2, #256),
 * each shown whole so nothing is cut off, and opening full size in a new
 * tab.
 *
 * `unoptimized`: the browser loads each photo straight from its signed
 * link. Next's image optimizer would otherwise download these private ID
 * photos and keep copies on our server (Next's docs say to use it for
 * images that need authentication).
 */
export default function VerificationReviewPhotos({
  photos,
  idType,
  landlordName,
  note,
}: VerificationReviewPhotosProps) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-2.5 max-[720px]:grid-cols-2">
        {photos.map((photo) => {
          const label = reviewPhotoLabel(photo.name, idType);
          return (
            <figure
              key={photo.name}
              className="border-divider-strong bg-surface hover:border-ring hover:bg-subtle overflow-hidden rounded-sm border transition-colors max-[720px]:last:odd:col-span-full"
            >
              <a
                href={photo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="focus-visible:outline-ring block focus-visible:outline-2 focus-visible:-outline-offset-2"
              >
                <div className="border-divider bg-background relative aspect-[4/3] w-full overflow-hidden border-b">
                  <Image
                    src={photo.url}
                    alt={
                      landlordName ? `${label} sent by ${landlordName}` : label
                    }
                    fill
                    unoptimized
                    sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 90vw"
                    className="object-contain"
                  />
                </div>
                <figcaption className="flex min-h-11 items-center justify-between gap-1.5 px-[9px] py-[7px] text-[0.77rem] font-[690]">
                  <span>{label}</span>
                  <ArrowUpRight
                    className="text-accent-foreground size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                </figcaption>
                <span className="sr-only">(opens full size in a new tab)</span>
              </a>
            </figure>
          );
        })}
      </div>
      <p className="text-muted-foreground text-[0.74rem]">{note}</p>
    </div>
  );
}
