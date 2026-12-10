"use client";

import { useEffect, type ComponentProps } from "react";
import { usePathname } from "next/navigation";
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";

function FollowRouteDefault({
  themeForRoute,
  storageKey,
}: {
  themeForRoute: string;
  storageKey: string;
}) {
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    try {
      if (theme === themeForRoute || localStorage.getItem(storageKey) !== null)
        return;
      setTheme(themeForRoute);
      // next-themes persists setTheme calls. Automatic defaults should not
      // turn into a saved preference when the user switches workspaces.
      localStorage.removeItem(storageKey);
    } catch {
      // The theme provider still supplies an initial theme without storage.
    }
  }, [theme, themeForRoute, storageKey, setTheme]);

  return null;
}

export function ThemeProvider({
  children,
  ...props
}: ComponentProps<typeof NextThemesProvider>) {
  const pathname = usePathname();
  const admin =
    pathname === "/dashboard/admin" ||
    pathname?.startsWith("/dashboard/admin/");
  const themeForRoute = admin ? "dark" : (props.defaultTheme ?? "light");

  return (
    <NextThemesProvider {...props} defaultTheme={themeForRoute}>
      <FollowRouteDefault
        themeForRoute={themeForRoute}
        storageKey={props.storageKey ?? "theme"}
      />
      {children}
    </NextThemesProvider>
  );
}
