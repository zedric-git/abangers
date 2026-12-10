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
        "focus-visible:outline-primary inline-flex min-h-11 shrink-0 items-center gap-2.5 font-[750] focus-visible:outline-2 focus-visible:outline-offset-[3px]",
        square
          ? "text-[1.25rem] tracking-[-0.025em]"
          : "text-[1.22rem] tracking-[-0.035em] max-[639px]:gap-1.5 max-[639px]:text-[1.03rem]",
        className,
      )}
    >
      <span
        className={cn(
          "bg-primary text-primary-foreground grid shrink-0 place-items-center",
          square
            ? "size-[34px] rounded-sm"
            : "size-[34px] rounded-[10px] max-[639px]:size-[31px]",
        )}
      >
        <Home
          aria-hidden="true"
          className={cn(square ? "size-5" : "size-5 max-[639px]:size-[18px]")}
        />
      </span>
      Abangers
    </Link>
  );
}
