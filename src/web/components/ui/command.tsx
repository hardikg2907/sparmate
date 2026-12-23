import { Command as CommandPrimitive } from "cmdk";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";
import { SearchIcon } from "../icons";

// cmdk reads the chosen row's id before the row is marked, so its input can name no row or the last one.
function announceSelection(root: HTMLDivElement | null) {
  if (!root) return;
  const sync = () => {
    const input = root.querySelector("[cmdk-input]");
    const id = root.querySelector('[cmdk-item][aria-selected="true"]')?.id;
    // Writing the same value again would wake the observer for ever.
    if (!input || input.getAttribute("aria-activedescendant") === (id ?? null)) return;
    if (id) input.setAttribute("aria-activedescendant", id);
    else input.removeAttribute("aria-activedescendant");
  };
  const observer = new MutationObserver(sync);
  observer.observe(root, { subtree: true, childList: true, attributeFilter: ["aria-selected", "aria-activedescendant"] });
  sync();
  return () => observer.disconnect();
}

export function Command({ className, ...rest }: Omit<ComponentProps<typeof CommandPrimitive>, "ref">) {
  return <CommandPrimitive ref={announceSelection} className={cn("flex min-h-0 w-full flex-col overflow-hidden text-popover-foreground outline-none", className)} {...rest} />;
}

export function CommandInput({ className, ...rest }: ComponentProps<typeof CommandPrimitive.Input>) {
  return (
    <div className="flex h-13 shrink-0 items-center gap-3 border-b border-border px-4">
      <SearchIcon size={17} className="text-muted-foreground" />
      <CommandPrimitive.Input className={cn("h-full w-full bg-transparent text-body outline-none placeholder:text-faint", className)} {...rest} />
    </div>
  );
}

export function CommandList({ className, ...rest }: ComponentProps<typeof CommandPrimitive.List>) {
  return <CommandPrimitive.List className={cn("min-h-0 flex-1 scroll-py-2 overflow-y-auto overscroll-contain p-2", className)} {...rest} />;
}

export function CommandEmpty(props: ComponentProps<typeof CommandPrimitive.Empty>) {
  return <CommandPrimitive.Empty className="px-3 py-8 text-center text-ui text-muted-foreground" {...props} />;
}

export function CommandGroup({ className, ...rest }: ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      className={cn(
        "pb-1.5 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-meta [&_[cmdk-group-heading]]:text-muted-foreground",
        className,
      )}
      {...rest}
    />
  );
}

export function CommandItem({ className, ...rest }: ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      className={cn(
        "flex min-h-10 cursor-pointer select-none items-center gap-3 rounded-md px-2.5 py-1.5 text-ui outline-none data-[disabled=true]:pointer-events-none data-[selected=true]:bg-accent data-[disabled=true]:opacity-50",
        className,
      )}
      {...rest}
    />
  );
}
