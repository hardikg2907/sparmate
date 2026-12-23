import { useLayoutEffect, useRef } from "react";
import { useDocumentTheme } from "../hooks/useDocumentTheme";
import { useThemeSwitch } from "../lib/themeToggle";
import { useDueDrillCount } from "../lib/useGym";
import { Link, useRoute, type PageName } from "../router";
import { CommandPalette, PALETTE_KEYS, isMac, openPalette } from "./CommandPalette";
import { BarChartIcon, FlaskIcon, HomeIcon, KeyboardIcon, ListIcon, MenuIcon, MoonIcon, SearchIcon, SlidersIcon, TrendIcon } from "./icons";
import { Logo } from "./Logo";
import { openShortcuts } from "./ShortcutsDialog";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSwitchItem, DropdownMenuTrigger, Kbd, cn } from "./ui";

export const TABS: { href: string; label: string; pages: PageName[]; icon: typeof HomeIcon }[] = [
  { href: "/", label: "Today", pages: ["home"], icon: HomeIcon },
  { href: "/practice", label: "Practice", pages: ["practice", "practice-dsa", "practice-drills", "practice-new"], icon: ListIcon },
  { href: "/progress", label: "Progress", pages: ["progress"], icon: TrendIcon },
];

export function currentPage(route: ReturnType<typeof useRoute>): PageName | null {
  if (route.name === "drill-detail") return "practice-drills";
  return route.name === "session" || route.name === "drill" || route.name === "not-found" ? null : route.name;
}

export function DueBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span className={cn("text-meta font-medium tabular-nums text-warning", className)} aria-label={`${count} due`}>
      {count}
    </span>
  );
}

/** The main bar of every page that is not a room. On a phone only the logo and the menu stay here, and the tabs move to the bottom bar. */
export function AppHeader({ testMode }: { testMode?: boolean }) {
  const route = useRoute();
  const page = currentPage(route);
  const dueDrills = useDueDrillCount();
  const theme = useDocumentTheme();
  const switchTheme = useThemeSwitch();
  const root = useRef<HTMLElement>(null);

  // The bar is taller in test mode and the strip can wrap, so its real height is published for the elements that sit below it.
  useLayoutEffect(() => {
    const bar = root.current;
    const scroller = bar?.closest<HTMLElement>(".page-canvas");
    if (!bar || !scroller) return;
    const publish = () => scroller.style.setProperty("--header-h", `${bar.offsetHeight}px`);
    publish();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(publish);
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  return (
    <header ref={root} className="sticky top-0 z-20 shrink-0 bg-background/80 backdrop-blur-md">
      <div className="flex h-14 items-center gap-2 border-b border-border px-4 sm:gap-4 sm:px-6 lg:gap-6">
        <Link href="/" aria-label="Sparmate, Today" className="flex min-h-10 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-md text-body font-bold tracking-[-0.02em]">
          <Logo size={18} />
          <span>Sparmate</span>
        </Link>
        <nav aria-label="Main" className="flex min-w-0 flex-1 items-center gap-0.5 max-sm:hidden">
          {TABS.map((tab) => {
            const current = page !== null && tab.pages.includes(page);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex h-9 shrink-0 items-center gap-1.5 rounded-md px-3 text-ui font-medium transition-colors",
                  current ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
                {tab.href === "/practice" ? <DueBadge count={dueDrills} /> : null}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:ml-0">
          <button
            type="button"
            onClick={openPalette}
            className="flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-ui text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground max-md:w-9 max-md:justify-center max-md:px-0 max-sm:hidden md:w-40 lg:w-52"
          >
            <SearchIcon size={15} />
            <span className="flex-1 text-left max-md:sr-only">Jump to…</span>
            <span className="text-meta max-md:hidden" aria-hidden="true">
              {PALETTE_KEYS.join(isMac ? "" : " ")}
            </span>
            <span className="sr-only">Shortcut {PALETTE_KEYS.join(" ")}</span>
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Menu" className="max-sm:size-10">
                <MenuIcon size={17} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[14rem]">
              <DropdownMenuItem asChild>
                <Link href="/settings" aria-current={page === "settings" ? "page" : undefined}>
                  <SlidersIcon size={16} className="text-muted-foreground" />
                  Settings
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/usage" aria-current={page === "usage" ? "page" : undefined}>
                  <BarChartIcon size={16} className="text-muted-foreground" />
                  Usage
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openShortcuts()}>
                <KeyboardIcon size={16} className="text-muted-foreground" />
                Keyboard shortcuts
                <Kbd className="ml-auto">?</Kbd>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuSwitchItem checked={theme === "dark"} onCheckedChange={(dark) => switchTheme(dark ? "dark" : "light")}>
                <MoonIcon size={16} className="text-muted-foreground" />
                Dark theme
              </DropdownMenuSwitchItem>
              {testMode ? (
                <>
                  <DropdownMenuSeparator />
                  <div role="note" className="flex items-center gap-2 px-2.5 py-2 text-ui text-warning">
                    <FlaskIcon size={16} />
                    Test mode is on
                  </div>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {testMode ? (
        <div role="status" className="border-b border-border py-0.5 text-center text-meta text-warning">
          Test mode: the model is faked
        </div>
      ) : null}
      <CommandPalette />
    </header>
  );
}

/** The tab bar of a phone. Jump opens the palette as a bottom sheet. */
export function BottomTabs() {
  const route = useRoute();
  const page = currentPage(route);
  const dueDrills = useDueDrillCount();
  const root = useRef<HTMLElement>(null);
  // A page's own fixed bottom bar must sit above this one, so the bar's real height (zero when hidden) is published.
  useLayoutEffect(() => {
    const bar = root.current;
    const scroller = bar?.closest<HTMLElement>(".page-canvas");
    if (!bar || !scroller) return;
    const publish = () => scroller.style.setProperty("--tabbar-h", `${bar.offsetHeight}px`);
    publish();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(publish);
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  const item = "relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-meta font-medium transition-colors";
  return (
    <nav ref={root} aria-label="Main" className="bottom-tabs fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-background/90 backdrop-blur-xl sm:hidden">
      {TABS.map((tab) => {
        const current = page !== null && tab.pages.includes(page);
        return (
          <Link key={tab.href} href={tab.href} aria-current={current ? "page" : undefined} className={cn(item, current ? "text-foreground" : "text-muted-foreground")}>
            <span className="relative">
              <tab.icon size={20} />
              {tab.href === "/practice" ? <DueBadge count={dueDrills} className="absolute -right-3.5 -top-1.5 px-1" /> : null}
            </span>
            {tab.label}
          </Link>
        );
      })}
      <button type="button" onClick={openPalette} className={cn(item, "text-muted-foreground")}>
        <SearchIcon size={20} />
        Jump
      </button>
    </nav>
  );
}
