import Link from "next/link";
import { Home } from "lucide-react";
import { cn } from "@/lib/utils";

export default function SiteBrand({
  className,
  square = false,
}: {
  className?: string;
  square?: boolean;
}) {
  return (
    <Link
      href="/"
      className={cn(
        "focus-visible:outline-primary inline-flex min-h-11 shrink-0 items-center gap-2.5 text-lg font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4",
        className,
      )}
    >
      <span
        className={cn(
          "bg-primary text-primary-foreground grid size-8 shrink-0 place-items-center sm:size-[34px]",
          square ? "rounded-sm" : "rounded-lg",
        )}
      >
        <Home aria-hidden="true" className="size-5" />
      </span>
      Abangers
    </Link>
  );
}
