import "../excalidraw-env";
import "@excalidraw/excalidraw/index.css";
import "./board.css";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type ForwardedRef } from "react";
import { CaptureUpdateAction, Excalidraw, MainMenu, exportToBlob, hashElementsVersion } from "@excalidraw/excalidraw";
import type { AppState, ExcalidrawImperativeAPI, ExcalidrawInitialDataState, UIOptions } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement, OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BoardPin } from "../../shared/types";
import { withFrameMembership } from "../../shared/graph/frames";
import { freeInsertPoint, type PlacedElement } from "./placement";
import { BoardPalette } from "./BoardPalette";
import { PinLayer } from "./PinLayer";
import { findStepFrame, hasStepFrames, newStepFrames, stepFrameAt } from "./stepFrames";
import { loadBoardFonts, loadSceneFonts } from "./fonts";
import { ImageIcon } from "../components/icons";
import { arrowSpecFor, shapeSpecFor, type ArrowPreset, type ShapeKind } from "./palette";
import { findShapeByLabel, isBindableShape, planArrow, planShape, type ArrowPlan, type BindableShape, type Point } from "./elements";
import { resolveBoardFocusTarget, type BoardFocusResult } from "../lib/roomAnchor";
import { type Track } from "../../shared/roundTypes";

export interface BoardProps {
  sessionId: string;
  /** Saved scene to start from (GET /api/sessions/:id/board). Loaded through Excalidraw's initialData. */
  initialElements: readonly Record<string, unknown>[];
  initialVersion: number;
  track: Track;
  theme: "light" | "dark";
  readOnly?: boolean;
  /** Notes the AI attached to elements, drawn over the canvas. */
  pins?: readonly BoardPin[];
  /** The step whose frame is in view when the board opens. */
  initialStep?: string | null;
  /** Called at most once per 1.5 s with the non-deleted elements and an incrementing version. */
  onSceneChange?: (elements: readonly Record<string, unknown>[], version: number) => void;
}

export interface BoardHandle {
  /** PNG of the whole scene, or of one frame cropped to its edges, as base64 without the data-URL prefix. */
  exportPng(frameId?: string): Promise<string>;
  getElements(): readonly Record<string, unknown>[];
  /** Reports a change still held back by the throttle at once, so the end of the round does not lose it. */
  flush(): void;
  /** Pans and zooms to a step's frame; null, or a step with no frame, shows the whole board. False when not ready. */
  showStep(step: string | null, animate?: boolean): boolean;
  /** Pans and zooms to a board element (or step frame fallback), selecting it when editable. */
  focusElement(elementId: string): BoardFocusResult;
}

declare global {
  interface Window {
    __irBoard?: {
      insertShape(kind: string, label?: string): string;
      connect(fromLabel: string, toLabel: string, label?: string): string;
      elements(): readonly Record<string, unknown>[];
    };
  }
}

const SCENE_EMIT_INTERVAL_MS = 1500;
const EXPORT_MAX_SIDE = 1568;
const INSERT_STEP = 28;
const INSERT_CYCLE = 8;

// Module-level so Excalidraw (a memoised component) does not re-render on every parent render.
const UI_OPTIONS: Partial<UIOptions> = {
  tools: { image: false },
  canvasActions: {
    loadScene: false,
    saveToActiveFile: false,
    export: false,
    saveAsImage: true,
    clearCanvas: true,
    changeViewBackgroundColor: true,
    toggleTheme: null,
  },
};

export const Board = forwardRef<BoardHandle, BoardProps>(function Board(props, ref) {
  // A new session starts a fresh Excalidraw: its saved scene can only be loaded through initialData at mount.
  return <BoardSession key={props.sessionId} {...props} handleRef={ref} />;
});

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error("The image could not be read."));
    reader.onload = () => {
      const url = String(reader.result);
      resolve(url.slice(url.indexOf(",") + 1));
    };
    reader.readAsDataURL(blob);
  });
}

async function exportScenePng(api: ExcalidrawImperativeAPI | null, frameId?: string): Promise<string> {
  if (!api) throw new Error("The board is not ready yet.");
  const elements = api.getSceneElements();
  const frame = frameId ? elements.find((el) => el.id === frameId && (el.type === "frame" || el.type === "magicframe")) : undefined;
  if (frameId && !frame) throw new Error("That frame is not on the board.");
  // Text drawn before its font has loaded falls back to a system face in the image.
  await loadSceneFonts(elements);
  await document.fonts.ready;
  const blob = await exportToBlob({
    elements,
    // Light colours on white whatever the screen theme is, so every reader of the image sees the same board.
    appState: { ...api.getAppState(), exportBackground: true, exportWithDarkMode: false, viewBackgroundColor: "#ffffff" },
    files: api.getFiles(),
    mimeType: "image/png",
    maxWidthOrHeight: EXPORT_MAX_SIDE,
    ...(frame ? { exportingFrame: frame as never } : {}),
  });
  return blobToBase64(blob);
}

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

const STYLE_PANEL_WIDTH = 232;
/** Below this width Excalidraw docks the panel elsewhere, so the view keeps the whole width. */
const STYLE_PANEL_MIN_WIDTH = 720;
/** The component dock floats over the left edge of the canvas. */
const DOCK_WIDTH = 56;
const DOT_GAP = 22;

function showStepOn(api: ExcalidrawImperativeAPI, step: string | null, animate: boolean): void {
  const elements = api.getSceneElements();
  const frame = step ? findStepFrame(elements as unknown as Record<string, unknown>[], step) : null;
  if (!frame && elements.length === 0) return;
  // A frame is far larger than what is usually drawn in it, so fitting the frame shows the drawing at about a third of
  // its size. Fitting the drawing keeps its labels readable; an empty frame is fitted whole. Membership follows the
  // same rule as the server's, because Excalidraw records it only for shapes dropped with the pointer.
  const frameId = frame ? String((frame as { id?: unknown }).id) : null;
  const drawn = frameId ? withFrameMembership(elements as unknown as Record<string, unknown>[]).filter((element) => element.frameId === frameId) : [];
  const target = frame ? (drawn.length > 0 ? (drawn as unknown as ExcalidrawElement[]) : [frame as unknown as ExcalidrawElement]) : elements;
  api.scrollToContent(target, {
    fitToViewport: true,
    // Excalidraw's style panel opens on the left once a shape or tool is picked, and would cover the first frame.
    canvasOffsets: { left: api.getAppState().width >= STYLE_PANEL_MIN_WIDTH ? STYLE_PANEL_WIDTH : DOCK_WIDTH },
    viewportZoomFactor: frame && drawn.length === 0 ? 0.92 : 0.9,
    // Without a cap a single small box would open at several hundred percent.
    maxZoom: 1,
    animate: animate && !reducedMotion(),
    duration: 240,
  });
}

/** Centre of the visible canvas in scene coordinates, shifted a little more on each call so inserts do not stack. */
function nextInsertPoint(api: ExcalidrawImperativeAPI, counter: { current: number }): Point {
  const { width, height, scrollX, scrollY, zoom } = api.getAppState();
  const shift = (counter.current % INSERT_CYCLE) * INSERT_STEP;
  counter.current += 1;
  return { x: width / 2 / zoom.value - scrollX + shift, y: height / 2 / zoom.value - scrollY + shift };
}

function paletteInsertPoint(api: ExcalidrawImperativeAPI, size: { width: number; height: number }): Point {
  const { width, height, scrollX, scrollY, zoom } = api.getAppState();
  return freeInsertPoint({ width, height, scrollX, scrollY, zoom: zoom.value }, api.getSceneElements() as unknown as PlacedElement[], size);
}

function applyArrowPlan(api: ExcalidrawImperativeAPI, plan: ArrowPlan): void {
  const replaced = new Map(plan.replaced.map((el) => [el.id, el]));
  api.updateScene({
    elements: [...api.getSceneElementsIncludingDeleted().map((el) => replaced.get(el.id) ?? el), ...plan.created],
    appState: { selectedElementIds: { [plan.arrowId]: true } },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
}

type SessionProps = BoardProps & { handleRef: ForwardedRef<BoardHandle> };

interface SceneState {
  /** Set by the first report from Excalidraw, which is the scene it just loaded and not an edit. */
  loaded: boolean;
  /** Fingerprint of the last scene seen, so scrolling, zooming and selecting do not count as edits. */
  lastHash: number;
  latest: readonly ExcalidrawElement[];
  dirty: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  version: number;
}

function BoardSession({ initialElements, initialVersion, track, theme, readOnly = false, pins = [], initialStep = null, onSceneChange, handleRef }: SessionProps) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const [fontsReady, setFontsReady] = useState(false);
  const readyRef = useRef(false);
  const ready = api !== null && fontsReady;
  const wrapRef = useRef<HTMLDivElement>(null);
  const insertCount = useRef(0);
  const emitRef = useRef(onSceneChange);
  const startElements = useRef(initialElements);
  // A fresh board starts with one empty frame per step. It goes in through initialData, because an update right
  // after mount is overwritten by Excalidraw's own start-up.
  const seeded = useRef(!readOnly && initialVersion === 0 && !hasStepFrames(initialElements));
  const [initialData] = useState<ExcalidrawInitialDataState>(() => ({
    elements: [...(seeded.current ? newStepFrames(track) : []), ...(initialElements as unknown as readonly ExcalidrawElement[])],
    scrollToContent: true,
    // The page draws the dotted paper behind the canvas. Images exported for the judge set their own white.
    appState: { viewBackgroundColor: "transparent" },
  }));
  const scene = useRef<SceneState>({ loaded: false, lastHash: 0, latest: [], dirty: false, timer: null, version: initialVersion });

  useEffect(() => {
    emitRef.current = onSceneChange;
  }, [onSceneChange]);

  useEffect(() => {
    apiRef.current = api;
  }, [api]);

  useEffect(() => {
    readyRef.current = ready;
  }, [ready]);

  // Shapes are measured when they are made, so inserting waits until the faces they use are loaded.
  useEffect(() => {
    let current = true;
    void loadBoardFonts().then(() => {
      if (current) setFontsReady(true);
    });
    return () => {
      current = false;
    };
  }, []);

  // Excalidraw places the pointer from where it last measured the canvas, which the side panes move.
  useEffect(() => {
    const el = wrapRef.current;
    if (!api || !el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => api.refresh());
    observer.observe(el);
    return () => observer.disconnect();
  }, [api]);

  // The dots move and scale with the drawing, or the paper would slide under it.
  useEffect(() => {
    const el = wrapRef.current;
    if (!api || !el) return;
    const place = (scrollX: number, scrollY: number, zoom: number) => {
      // Far out, the dots would crowd into a grey wash.
      const gap = DOT_GAP * (zoom < 0.5 ? zoom * 4 : Math.max(zoom, 1));
      el.style.setProperty("--dot-gap", `${gap}px`);
      el.style.setProperty("--dot-x", `${scrollX * zoom}px`);
      el.style.setProperty("--dot-y", `${scrollY * zoom}px`);
    };
    return api.onScrollChange((scrollX, scrollY, zoom) => place(scrollX, scrollY, zoom.value));
  }, [api]);

  const flush = useCallback(() => {
    const s = scene.current;
    if (s.timer) {
      clearTimeout(s.timer);
      s.timer = null;
    }
    if (!s.dirty) return;
    s.dirty = false;
    s.version += 1;
    emitRef.current?.(s.latest.filter((el) => !el.isDeleted) as unknown as Record<string, unknown>[], s.version);
  }, []);

  // Leaving the room right after drawing must not lose the last second of work.
  useEffect(() => flush, [flush]);

  const handleChange = useCallback(
    (elements: readonly OrderedExcalidrawElement[], appState: AppState) => {
      // The image dialog needs white paper for as long as it is open; the page draws the paper the rest of the time.
      const paper = appState.openDialog?.name === "imageExport" ? "#ffffff" : "transparent";
      if (appState.viewBackgroundColor !== paper) apiRef.current?.updateScene({ appState: { viewBackgroundColor: paper }, captureUpdate: CaptureUpdateAction.NEVER });
      const s = scene.current;
      const hash = hashElementsVersion(elements);
      if (!s.loaded) {
        s.loaded = true;
        s.lastHash = hash;
        s.latest = elements;
        // The seeded frames are not an edit he made, but the server needs them to read the board by step.
        if (seeded.current) {
          s.dirty = true;
          s.timer = setTimeout(flush, SCENE_EMIT_INTERVAL_MS);
        }
        return;
      }
      if (hash === s.lastHash) return;
      s.lastHash = hash;
      s.latest = elements;
      s.dirty = true;
      if (!s.timer) s.timer = setTimeout(flush, SCENE_EMIT_INTERVAL_MS);
    },
    [flush],
  );

  const focusCanvas = useCallback(() => {
    wrapRef.current?.querySelector<HTMLElement>(".excalidraw")?.focus({ preventScroll: true });
  }, []);

  const insertShape = useCallback((kind: string, label?: string): string => {
    const current = apiRef.current;
    if (!current || !readyRef.current) throw new Error("The board is not ready yet.");
    const spec = shapeSpecFor(kind);
    if (!spec) throw new Error(`Unknown shape kind: ${kind}`);
    const at = paletteInsertPoint(current, spec);
    // Excalidraw puts an element in a frame only for pointer gestures, so a palette insert joins the frame it lands in.
    const frame = stepFrameAt(current.getSceneElements() as unknown as Record<string, unknown>[], at.x, at.y);
    const created = planShape(spec, label ?? spec.defaultLabel, at).map((el) => (frame ? { ...el, frameId: String(frame.id) } : el));
    const shape = created.find((el) => el.customData?.kind === kind) ?? created[0];
    if (!shape) throw new Error("The shape could not be created.");
    current.updateScene({
      elements: [...current.getSceneElementsIncludingDeleted(), ...created],
      appState: { selectedElementIds: { [shape.id]: true } },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    return shape.id;
  }, []);

  const insertArrow = useCallback((preset: ArrowPreset) => {
    const current = apiRef.current;
    const spec = arrowSpecFor(preset);
    if (!current || !spec || !readyRef.current) return;
    const byId = new Map<string, ExcalidrawElement>(current.getSceneElements().map((el) => [el.id, el]));
    // Key order is selection order, so the first shape picked becomes the arrow's start.
    const picked = Object.keys(current.getAppState().selectedElementIds)
      .map((id) => byId.get(id))
      .filter((el): el is BindableShape => el !== undefined && isBindableShape(el));
    const joined = picked.length === 1 || picked.length === 2;
    const plan = planArrow({
      from: joined ? (picked[0] ?? null) : null,
      to: picked.length === 2 ? (picked[1] ?? null) : null,
      at: nextInsertPoint(current, insertCount),
      label: spec.label,
      strokeStyle: spec.strokeStyle,
      startArrowhead: spec.startArrowhead,
      endArrowhead: spec.endArrowhead,
      kind: spec.preset,
      clean: true,
    });
    applyArrowPlan(current, plan);
  }, []);

  const connect = useCallback((fromLabel: string, toLabel: string, label = ""): string => {
    const current = apiRef.current;
    if (!current || !readyRef.current) throw new Error("The board is not ready yet.");
    const elements = current.getSceneElements();
    const from = findShapeByLabel(elements, fromLabel);
    const to = findShapeByLabel(elements, toLabel);
    if (!from) throw new Error(`No shape is labelled "${fromLabel}".`);
    if (!to) throw new Error(`No shape is labelled "${toLabel}".`);
    const plan = planArrow({
      from,
      to,
      at: nextInsertPoint(current, insertCount),
      label,
      strokeStyle: "solid",
      startArrowhead: null,
      endArrowhead: "arrow",
      clean: false,
    });
    applyArrowPlan(current, plan);
    return plan.arrowId;
  }, []);

  useImperativeHandle(
    handleRef,
    () => ({
      exportPng: (frameId?: string) => exportScenePng(apiRef.current, frameId),
      showStep: (step: string | null, animate = true) => {
        const current = apiRef.current;
        if (!current) return false;
        showStepOn(current, step, animate);
        return true;
      },
      focusElement: (elementId: string): BoardFocusResult => {
        const current = apiRef.current;
        if (!current) return "not_ready";
        const resolution = resolveBoardFocusTarget(current.getSceneElements(), elementId);
        if (resolution.kind === "missing") return "missing";
        if (resolution.kind === "step") {
          showStepOn(current, resolution.step, true);
          return "focused";
        }
        const { targets } = resolution;
        current.scrollToContent(targets, {
          fitToViewport: true,
          canvasOffsets: { left: current.getAppState().width >= STYLE_PANEL_MIN_WIDTH ? STYLE_PANEL_WIDTH : DOCK_WIDTH },
          viewportZoomFactor: 0.45,
          maxZoom: 1,
          animate: !reducedMotion(),
          duration: 240,
        });
        if (!readOnly) {
          current.updateScene({
            appState: { selectedElementIds: Object.fromEntries(targets.map((t) => [t.id, true])) },
            captureUpdate: CaptureUpdateAction.NEVER,
          });
        }
        return "focused";
      },
      getElements: () => {
        const current = apiRef.current;
        const elements = current ? current.getSceneElements() : startElements.current.filter((el) => !el.isDeleted);
        return elements as unknown as readonly Record<string, unknown>[];
      },
      flush,
    }),
    [flush, readOnly],
  );

  // Opens on the step he is working on rather than the whole board; it waits a moment so Excalidraw's own
  // first fit has already happened and does not undo it.
  const openedOn = useRef(false);
  useEffect(() => {
    if (!api || !ready || openedOn.current || !initialStep) return;
    const timer = setTimeout(() => {
      openedOn.current = true;
      showStepOn(api, initialStep, false);
    }, 60);
    return () => clearTimeout(timer);
  }, [api, ready, initialStep]);

  useEffect(() => {
    if (!api || !ready || new URLSearchParams(window.location.search).get("testhooks") !== "1") return;
    const hooks: NonNullable<Window["__irBoard"]> = {
      insertShape,
      connect,
      elements: () => api.getSceneElements() as unknown as readonly Record<string, unknown>[],
    };
    window.__irBoard = hooks;
    return () => {
      if (window.__irBoard === hooks) delete window.__irBoard;
    };
  }, [api, ready, insertShape, connect]);

  return (
    <div ref={wrapRef} className="ir-board">
      <div className="ir-board__canvas">
        <div className="ir-board__canvas-inner">
          {!readOnly && (
            <BoardPalette
              track={track}
              disabled={!ready}
              onInsertShape={(kind: ShapeKind, fromMouse) => {
                insertShape(kind);
                if (fromMouse) focusCanvas();
              }}
              onInsertArrow={(preset, fromMouse) => {
                insertArrow(preset);
                if (fromMouse) focusCanvas();
              }}
            />
          )}
          <Excalidraw excalidrawAPI={setApi} initialData={initialData} theme={theme} viewModeEnabled={readOnly} aiEnabled={false} UIOptions={UI_OPTIONS} onChange={handleChange}>
            <MainMenu>
              <MainMenu.Item
                icon={<ImageIcon size={16} />}
                data-testid="image-export-button"
                onSelect={() =>
                  // The dialog copies the canvas colour as it opens, and black lines on a see-through image vanish in a dark viewer.
                  api?.updateScene({ appState: { viewBackgroundColor: "#ffffff", openDialog: { name: "imageExport" } }, captureUpdate: CaptureUpdateAction.NEVER })
                }
              >
                Save as image
              </MainMenu.Item>
              <MainMenu.DefaultItems.ClearCanvas />
              <MainMenu.DefaultItems.ChangeCanvasBackground />
              <MainMenu.DefaultItems.Help />
            </MainMenu>
          </Excalidraw>
          <PinLayer api={api} pins={pins} />
        </div>
      </div>
    </div>
  );
}
