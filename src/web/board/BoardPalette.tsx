import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  BalancerIcon,
  CacheIcon,
  CdnIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClassIcon,
  ClientIcon,
  DatabaseIcon,
  ExternalSystemIcon,
  InterfaceIcon,
  ListIcon,
  NetworkIcon,
  QueueIcon,
  SearchIndexIcon,
  ServiceIcon,
  StorageIcon,
  WorkerIcon,
} from "../components/icons";
import { Tooltip, cn } from "../components/ui";
import { ARROW_SPECS, HLD_SHAPES, LLD_SHAPES, type ArrowPreset, type ArrowSpec, type ShapeKind, type ShapeSpec, type StrokeStyle } from "./palette";
import { hasCode, type Track } from "../../shared/roundTypes";

export interface PaletteProps {
  track: Track;
  /** True until Excalidraw has handed over its API. */
  disabled: boolean;
  /** `focusCanvas` is true for a mouse click, so Delete and the arrow keys act on the new shape at once. */
  onInsertShape: (kind: ShapeKind, focusCanvas: boolean) => void;
  onInsertArrow: (preset: ArrowPreset, focusCanvas: boolean) => void;
}

const COLLAPSED_KEY = "sparmate-palette-collapsed";

/** Without a saved choice the dock starts folded on a phone, where it would cover a third of the board. */
function readCollapsed(): boolean {
  try {
    const saved = localStorage.getItem(COLLAPSED_KEY);
    if (saved !== null) return saved === "1";
  } catch {
    // The width then decides.
  }
  return typeof matchMedia === "function" && matchMedia("(width < 48rem)").matches;
}

/** Whether the dock is folded to its toggle, kept per browser so the choice survives a reload. */
function usePaletteCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
    } catch {
      // The panel then opens again on the next visit, which is harmless.
    }
  };
  return [collapsed, toggle];
}

interface Entry {
  id: string;
  title: string;
  icon: ReactNode;
  /** What to do after it lands, shown with its name. */
  help: string;
  run: (focusCanvas: boolean) => void;
}

interface Section {
  heading: string;
  entries: Entry[];
}

const SHAPE_ICON: Record<ShapeKind, (props: { size?: number }) => ReactNode> = {
  client: ClientIcon,
  load_balancer: BalancerIcon,
  api_gateway: NetworkIcon,
  service: ServiceIcon,
  worker: WorkerIcon,
  database: DatabaseIcon,
  cache: CacheIcon,
  queue: QueueIcon,
  object_storage: StorageIcon,
  cdn: CdnIcon,
  search_index: SearchIndexIcon,
  external: ExternalSystemIcon,
  class: ClassIcon,
  interface: InterfaceIcon,
  enum: ListIcon,
};

const RENAME_HELP = "Double-click a shape to rename it.";
const RELATION_HELP = "Select one or two shapes, then pick a relation. The first shape selected is the start.";

function dash(style: StrokeStyle): string | undefined {
  if (style === "dashed") return "4 3";
  if (style === "dotted") return "1.5 3";
  return undefined;
}

/** The arrowheads are what tell the relations apart, so they are drawn rather than picked from an icon set. */
function ArrowGlyph({ spec }: { spec: ArrowSpec }) {
  const x0 = spec.startArrowhead ? 8 : 2;
  const x1 = spec.endArrowhead === "triangle_outline" ? 14 : 20;
  return (
    <svg width={20} height={20} viewBox="0 0 22 22" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
        <line x1={x0} y1={11} x2={x1} y2={11} strokeDasharray={dash(spec.strokeStyle)} />
        {spec.startArrowhead === "diamond" && <polygon points="1,11 4.5,8 8,11 4.5,14" fill="currentColor" />}
        {spec.endArrowhead === "triangle_outline" && <polygon points="21,11 14,6.5 14,15.5" />}
        {spec.endArrowhead === "arrow" && <polyline points="16,7 21,11 16,15" />}
      </g>
    </svg>
  );
}

export function BoardPalette({ track, disabled, onInsertShape, onInsertArrow }: PaletteProps) {
  const uid = useId().replace(/:/g, "");
  const listId = `${uid}-list`;
  const helpId = `${uid}-help`;
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const [collapsed, toggleCollapsed] = usePaletteCollapsed();

  const shapeEntry = (spec: ShapeSpec): Entry => {
    const Glyph = SHAPE_ICON[spec.kind];
    return { id: spec.kind, title: spec.title, icon: <Glyph size={16} />, help: RENAME_HELP, run: (focusCanvas) => onInsertShape(spec.kind, focusCanvas) };
  };
  const arrowEntry = (spec: ArrowSpec): Entry => ({
    id: spec.preset,
    title: spec.title,
    icon: <ArrowGlyph spec={spec} />,
    help: RELATION_HELP,
    run: (focusCanvas) => onInsertArrow(spec.preset, focusCanvas),
  });

  const code = hasCode(track);
  const sections: Section[] = code
    ? [
        { heading: "Classes", entries: LLD_SHAPES.map(shapeEntry) },
        { heading: "Relations", entries: ARROW_SPECS.map(arrowEntry) },
      ]
    : [{ heading: "Components", entries: HLD_SHAPES.map(shapeEntry) }];
  const flat = sections.flatMap((s) => s.entries);
  const current = Math.min(active, flat.length - 1);

  function focusAt(index: number) {
    const next = (index + flat.length) % flat.length;
    setActive(next);
    buttons.current[next]?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    switch (event.key) {
      case "ArrowDown":
      case "ArrowRight":
        event.preventDefault();
        focusAt(current + 1);
        break;
      case "ArrowUp":
      case "ArrowLeft":
        event.preventDefault();
        focusAt(current - 1);
        break;
      case "Home":
        event.preventDefault();
        focusAt(0);
        break;
      case "End":
        event.preventDefault();
        focusAt(flat.length - 1);
        break;
    }
  }

  let index = -1;
  return (
    <aside className={cn("ir-palette", collapsed && "ir-palette--collapsed")} data-testid="board-palette" aria-label="Board palette">
      <div
        id={listId}
        className="ir-palette__list"
        role="toolbar"
        aria-orientation="vertical"
        aria-label={code ? "Add a class or relation" : "Add a component"}
        aria-describedby={helpId}
        onKeyDown={onKeyDown}
        inert={collapsed}
        hidden={collapsed}
      >
        {sections.map((section) => (
          <div key={section.heading} role="group" aria-label={section.heading} className="ir-palette__group">
            {section.entries.map((entry) => {
              index += 1;
              const i = index;
              return (
                <Tooltip
                  key={entry.id}
                  content={
                    <>
                      <span className="font-semibold">{entry.title}.</span> {entry.help}
                    </>
                  }
                  side="right"
                >
                  <button
                    ref={(el) => {
                      buttons.current[i] = el;
                    }}
                    type="button"
                    className="ir-palette__item"
                    tabIndex={i === current ? 0 : -1}
                    disabled={disabled}
                    data-kind={entry.id}
                    onFocus={() => setActive(i)}
                    onClick={(event) => entry.run(event.detail > 0)}
                  >
                    {entry.icon}
                    <span className="sr-only">{entry.title}</span>
                  </button>
                </Tooltip>
              );
            })}
          </div>
        ))}
      </div>
      <span id={helpId} className="sr-only">
        {RENAME_HELP} {code ? RELATION_HELP : ""}
      </span>
      <Tooltip content={collapsed ? "Show the palette" : "Hide the palette"} side="right">
        <button
          type="button"
          className="ir-palette__toggle"
          aria-expanded={!collapsed}
          aria-controls={listId}
          aria-label={collapsed ? "Show the palette" : "Hide the palette"}
          onClick={toggleCollapsed}
        >
          {collapsed ? <ChevronRightIcon size={14} /> : <ChevronLeftIcon size={14} />}
        </button>
      </Tooltip>
    </aside>
  );
}
