import Link from "next/link";
import AbangersLogo from "@/components/AbangersLogo";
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
          "grid shrink-0 place-items-center border border-white/15 bg-[#28203a] p-1.5",
          square
            ? "size-[34px] rounded-sm"
            : "size-[34px] rounded-[10px] max-[639px]:size-[31px] max-[639px]:p-1",
        )}
      >
        <AbangersLogo className="size-full" />
      </span>
      Abangers
    </Link>
  );
}
