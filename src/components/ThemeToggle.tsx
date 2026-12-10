"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

const subscribe = () => () => {};

export default function ThemeToggle({ className }: { className?: string }) {
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const { resolvedTheme, setTheme } = useTheme();
  const dark = mounted && resolvedTheme === "dark";
  const label = dark ? "Switch to light theme" : "Switch to dark theme";
  const Icon = dark ? Sun : Moon;

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setTheme(dark ? "light" : "dark")}
      className={cn(
        "btn-surface-depth group border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle focus-visible:outline-ring inline-grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg border focus-visible:outline-2 focus-visible:outline-offset-[3px]",
        "pointer-coarse:size-11",
        className,
      )}
    >
      <Icon
        aria-hidden="true"
        className="size-[18px] transition-transform duration-300 group-hover:rotate-12"
      />
    </button>
  );
}
