<script setup lang="ts">
/**
 * VisualContainer.vue – The canvas, its render loop, and all mouse input.
 *
 * This is the heart of the application. It owns the `<canvas>`, keeps its
 * backing store sized for the device's pixel ratio, and runs a single
 * `requestAnimationFrame` loop that redraws only when the frame changed
 * (a dirty flag, per plan Section 0.9).
 *
 * Rendering pipeline per frame:
 *   1. Resolve the layout engine for the frame's `layout` type.
 *   2. Position every entity (layouts mutate entities in place).
 *   3. Draw edges, entities, overflow labels, then the overlay.
 *
 * Pointer handling:
 *   - `mousemove` → hit-test → show the tooltip for the hovered entity.
 *   - `click`     → select the entity (or clear the selection).
 *   - keyboard    → +/- zoom, arrows pan, 0 resets, Enter cycles the selection.
 *
 * Everything is cleaned up on unmount: observers, timers, and the rAF loop.
 */

import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useVisualizerStore } from "@/stores/visualizer";
import { useTheme } from "@/composables/useTheme";
import { DPR, getLogicalCoords, scaleContext } from "@/visualization/HiDPI";
import { applyArrayLayout } from "@/visualization/layout/ArrayLayout";
import { applyGraphLayout } from "@/visualization/layout/GraphLayout";
import { applyGridLayout } from "@/visualization/layout/GridLayout";
import { applyPointLayout } from "@/visualization/layout/PointLayout";
import { applyTextLayout } from "@/visualization/layout/TextLayout";
import { applyTreeLayout } from "@/visualization/layout/TreeLayout";
import { renderEdges } from "@/visualization/renderers/EdgeRenderer";
import { renderEntities } from "@/visualization/renderers/EntityRenderer";
import { renderLabels } from "@/visualization/renderers/LabelRenderer";
import { renderOverlay } from "@/visualization/renderers/OverlayRenderer";
import { hitTest } from "@/visualization/interaction/HitTester";
import TooltipOverlay from "@/visualization/interaction/TooltipOverlay.vue";
import { clampPan, pinchViewport } from "@/composables/zoom";
import type { LayoutType, VisualEntity, VisualFrame } from "@/types";

/**
 * Optional frame source. Left unset the container follows the store; compare
 * mode passes a second engine's frame so two canvases can render side by side.
 */
const props = defineProps<{
    frame?: VisualFrame | null;
    totalSteps?: number;
    label?: string;
    busy?: boolean;
}>();

const store = useVisualizerStore();
const { theme } = useTheme();

/** Frame to render, either the compare prop or the primary store frame. */
const frameRef = computed(() => (props.frame === undefined ? store.currentFrame : props.frame));

/** Total step count for the overlay, from the prop or the store. */
const stepsRef = computed(() =>
    props.totalSteps === undefined ? store.totalSteps : props.totalSteps,
);

/** The canvas element, reached through the template ref. */
const canvasEl = ref<HTMLCanvasElement | null>(null);

/** The current frame reference, so layouts only re-run when it changes. */
let lastFrameKey: object | null = null;

/** Dirty flag – set whenever a redraw is needed; read by the rAF loop. */
let dirty = true;

/** The canvas 2D context, acquired once on mount. */
let ctx: CanvasRenderingContext2D | null = null;

/** Resize observer for keeping the canvas size in sync with the container. */
let resizeObserver: ResizeObserver | null = null;

/** Handle of the rAF loop so it can be canceled on unmount. */
let rafId = 0;

/** The entity currently hovered (drives the tooltip), or null. */
const hoveredEntity = ref<VisualEntity | null>(null);

/** Cursor position within the visible canvas, before zoom and pan. */
const mousePos = ref({ x: 0, y: 0 });

/** Local selection for compare canvases; the primary canvas uses the store. */
const localSelected = ref<VisualEntity | null>(null);

/** The entity whose overlay outline is drawn. */
const entityRef = computed(() =>
    props.frame === undefined ? store.selectedEntity : localSelected.value,
);

/**
 * Visual zoom and pan. The canvas keeps its logical size; a CSS transform
 * magnifies the rendered bitmap, and pointer coordinates are divided by the
 * scale before hit testing so clicks still land on the right entity.
 */
const zoom = ref({ scale: 1, x: 0, y: 0 });

/** Transform applied to the canvas element. */
const canvasStyle = computed(() => ({
    transform: `translate(${zoom.value.x}px, ${zoom.value.y}px) scale(${zoom.value.scale})`,
}));

/** Canvas dimensions in CSS pixels, for clamping. */
function canvasSize(): { width: number; height: number } {
    return { width: canvasEl.value?.clientWidth ?? 0, height: canvasEl.value?.clientHeight ?? 0 };
}

/** Convert a pointer event into untransformed logical canvas coordinates. */
function logicalPoint(event: MouseEvent | Touch): { x: number; y: number } {
    const canvas = canvasEl.value;
    if (!canvas) {
        return { x: 0, y: 0 };
    }
    const rect = canvas.getBoundingClientRect();
    const point = getLogicalCoords(event.clientX, event.clientY, rect, DPR);
    return { x: point.x / zoom.value.scale, y: point.y / zoom.value.scale };
}

/** Gesture bookkeeping, kept out of reactivity. */
let touchStart: { x: number; y: number; time: number } | null = null;
let panStart: { x: number; y: number; originX: number; originY: number } | null = null;
let pinchStart: {
    distance: number;
    scale: number;
    x: number;
    y: number;
    midX: number;
    midY: number;
    originX: number;
    originY: number;
} | null = null;
let lastTap = 0;

/** Distance between the two active touches. */
function touchDistance(a: Touch, b: Touch): number {
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

/** Reset the viewport to 1x. */
function resetZoom(): void {
    zoom.value = { scale: 1, x: 0, y: 0 };
}

/** Capture the starting geometry of a two-finger pinch. */
function beginPinch(touches: TouchList): void {
    const a = touches[0];
    const b = touches[1];
    if (!a || !b) {
        return;
    }
    // Pan lives in canvas space while touch midpoints are client-relative.
    // The untransformed canvas origin reconciles them; with transform-origin
    // 0 0 the rect's left edge is the layout origin plus the current pan.
    const rect = canvasEl.value?.getBoundingClientRect();
    const originX = rect ? rect.left - zoom.value.x : 0;
    const originY = rect ? rect.top - zoom.value.y : 0;
    pinchStart = {
        distance: Math.max(1, touchDistance(a, b)),
        scale: zoom.value.scale,
        x: zoom.value.x,
        y: zoom.value.y,
        midX: (a.clientX + b.clientX) / 2 - originX,
        midY: (a.clientY + b.clientY) / 2 - originY,
        originX,
        originY,
    };
    touchStart = null;
}

function handleTouchStart(event: TouchEvent): void {
    const touches = event.touches;
    if (touches.length === 2) {
        beginPinch(touches);
        return;
    }
    const touch = touches[0];
    if (!touch) {
        return;
    }
    // Always track the tap/swipe start; when zoomed, also track the pan.
    touchStart = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    if (zoom.value.scale > 1) {
        panStart = {
            x: touch.clientX,
            y: touch.clientY,
            originX: zoom.value.x,
            originY: zoom.value.y,
        };
    }
}

function handleTouchMove(event: TouchEvent): void {
    const touches = event.touches;
    if (touches.length === 2 && !pinchStart) {
        // A second finger landed after the gesture began.
        beginPinch(touches);
    }
    if (touches.length === 2 && pinchStart) {
        event.preventDefault();
        const [a, b] = [touches[0]!, touches[1]!];
        const { width, height } = canvasSize();
        zoom.value = pinchViewport(
            pinchStart,
            (a.clientX + b.clientX) / 2 - pinchStart.originX,
            (a.clientY + b.clientY) / 2 - pinchStart.originY,
            Math.max(1, touchDistance(a, b)),
            width,
            height,
        );
        return;
    }
    if (touches.length === 1 && panStart) {
        event.preventDefault();
        const touch = touches[0]!;
        const { width, height } = canvasSize();
        const panned = clampPan(
            panStart.originX + (touch.clientX - panStart.x),
            panStart.originY + (touch.clientY - panStart.y),
            zoom.value.scale,
            width,
            height,
        );
        zoom.value = { ...zoom.value, ...panned };
    }
}

function handleTouchEnd(event: TouchEvent): void {
    if (pinchStart) {
        if (event.touches.length < 2) {
            pinchStart = null;
            // A pinch that ended at 1x should snap back to the exact origin.
            if (zoom.value.scale <= 1.01) {
                resetZoom();
            }
        }
        return;
    }
    if (panStart) {
        panStart = null;
    }
    if (touchStart) {
        const touch = event.changedTouches[0];
        const dx = touch ? touch.clientX - touchStart.x : 0;
        const dy = touch ? touch.clientY - touchStart.y : 0;
        const elapsed = Date.now() - touchStart.time;
        const isTap = Math.abs(dx) < 10 && Math.abs(dy) < 10 && elapsed < 300;
        if (isTap && Date.now() - lastTap < 300) {
            resetZoom();
            lastTap = 0;
        } else if (isTap) {
            lastTap = Date.now();
        } else if (
            Math.abs(dx) > 40 &&
            Math.abs(dy) < 60 &&
            elapsed < 800 &&
            zoom.value.scale === 1 &&
            props.frame === undefined
        ) {
            // Swipe left advances; swipe right goes back.
            if (dx < 0) {
                store.nextStep();
            } else {
                store.prevStep();
            }
        }
        touchStart = null;
    }
}

/** Ctrl+wheel (or a trackpad pinch) zooms around the cursor. */
function handleWheel(event: WheelEvent): void {
    if (!event.ctrlKey) {
        return;
    }
    event.preventDefault();
    const canvas = canvasEl.value;
    if (!canvas) {
        return;
    }
    const rect = canvas.getBoundingClientRect();
    const cursorX = event.clientX - rect.left;
    const cursorY = event.clientY - rect.top;
    const scale = Math.min(4, Math.max(1, zoom.value.scale * (event.deltaY < 0 ? 1.1 : 1 / 1.1)));
    const ratio = scale / zoom.value.scale;
    const { width, height } = canvasSize();
    // cursorX is measured against the transformed element, so the logical
    // point under the cursor is cursorX / scale. Keeping it fixed gives
    // x' = x + cursorX * (1 - ratio) (same for y).
    const panned = clampPan(
        zoom.value.x + cursorX * (1 - ratio),
        zoom.value.y + cursorY * (1 - ratio),
        scale,
        width,
        height,
    );
    zoom.value = { scale, x: panned.x, y: panned.y };
}

// Mark the canvas dirty whenever a new frame arrives. Each frame is a distinct
// object, so comparing by reference is enough. Hover and compare selection
// point at entities of the previous frame, so they are dropped too.
watch(frameRef, () => {
    dirty = true;
    hoveredEntity.value = null;
    if (props.frame !== undefined) {
        localSelected.value = null;
    }
});

// A redraw must also occur when the selected entity or the theme changes.
watch(entityRef, () => {
    dirty = true;
});

watch(theme, () => {
    dirty = true;
});

/**
 * Size the canvas backing store to the container's physical pixels and scale
 * the context so every draw command stays in logical CSS pixels.
 */
function resizeCanvas(): void {
    const canvas = canvasEl.value;
    const ctx2d = ctx;
    if (!canvas || !ctx2d) {
        return;
    }

    const { clientWidth, clientHeight } = canvas;
    canvas.width = Math.max(1, Math.round(clientWidth * DPR));
    canvas.height = Math.max(1, Math.round(clientHeight * DPR));
    ctx2d.setTransform(1, 0, 0, 1, 0, 0);
    scaleContext(ctx2d, DPR);

    // A resize may reflow the layout, so force a redraw and re-layout.
    lastFrameKey = null;
    dirty = true;
}

/**
 * Apply the layout engine matching the frame's declared layout type.
 */
function applyLayout(): void {
    const canvas = canvasEl.value;
    const frame = frameRef.value;
    if (!canvas || !frame) {
        return;
    }

    // Only re-run layout when a *different* frame arrives; the layout engines
    // mutate entities in place, so re-running on the same frame is pointless.
    if (frame === lastFrameKey) {
        return;
    }
    lastFrameKey = frame;

    const w = canvas.clientWidth;
    const h = canvas.clientHeight;

    // Dispatch to the layout engine the algorithm asked for.
    switch (frame.layout as LayoutType) {
        case "array":
            applyArrayLayout(frame, w, h);
            break;
        case "grid":
        case "matrix":
            applyGridLayout(frame, w, h);
            break;
        case "tree":
            applyTreeLayout(frame, w, h);
            break;
        case "graph":
            applyGraphLayout(frame, w, h);
            break;
        case "text":
            applyTextLayout(frame, w, h);
            break;
        case "point":
            applyPointLayout(frame, w, h);
            break;
    }
}

/**
 * Draw the current frame: edges first, entities, labels, then the overlay.
 */
function draw(): void {
    const canvas = canvasEl.value;
    const frame = frameRef.value;
    if (!canvas || !ctx || !frame) {
        return;
    }

    // Match the canvas surface to the active theme before repainting.
    const themeBg = getComputedStyle(canvas).getPropertyValue("--color-bg-canvas").trim();
    ctx.fillStyle = themeBg || "#FFFFFF";
    ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);

    // Edges first so nodes are painted on top of their connecting lines.
    renderEdges(ctx, frame);
    renderEntities(ctx, frame);
    renderLabels(ctx, frame);
    renderOverlay(
        ctx,
        frame,
        canvas.clientWidth,
        canvas.clientHeight,
        stepsRef.value,
        entityRef.value,
    );
}

/**
 * The single requestAnimationFrame loop. It redraws only when something marked
 * the canvas dirty, otherwise it idles cheaply at 60fps.
 */
function renderLoop(): void {
    rafId = requestAnimationFrame(renderLoop);
    // The canvas only dances when it is asked to – lazy like a well-rested cat.
    if (!dirty) {
        return;
    }
    dirty = false;
    applyLayout();
    draw();
}

/** Convert a mouse event to logical canvas coordinates and hit-test it. */
function handleMouseMove(event: MouseEvent): void {
    const frame = frameRef.value;
    if (!frame) {
        return;
    }

    const { x, y } = logicalPoint(event);
    const bounds = canvasEl.value?.parentElement?.getBoundingClientRect();
    if (bounds) {
        mousePos.value = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    }

    // Find what the cursor is over; the tooltip follows the hovered entity.
    hoveredEntity.value = hitTest(frame.entities, x, y);
}

/** Hide the tooltip when the cursor leaves the canvas entirely. */
function handleMouseLeave(): void {
    hoveredEntity.value = null;
}

/** Clicking an entity selects it (or deselects when clicking empty space). */
function handleClick(event: MouseEvent): void {
    const frame = frameRef.value;
    if (!frame) {
        return;
    }

    const { x, y } = logicalPoint(event);
    const hit = hitTest(frame.entities, x, y);
    if (props.frame === undefined) {
        store.selectedEntity = hit;
    } else {
        localSelected.value = hit;
    }
}

/** Zoom around the canvas centre, clamped to 1x–4x. */
function zoomBy(factor: number): void {
    const { width, height } = canvasSize();
    const scale = Math.min(4, Math.max(1, zoom.value.scale * factor));
    const ratio = scale / zoom.value.scale;
    const cx = width / 2;
    const cy = height / 2;
    const panned = clampPan(
        zoom.value.x + cx * (1 - ratio),
        zoom.value.y + cy * (1 - ratio),
        scale,
        width,
        height,
    );
    zoom.value = { scale, x: panned.x, y: panned.y };
}

/** Pan the viewport by a pixel offset, clamped to the content bounds. */
function panBy(dx: number, dy: number): void {
    const { width, height } = canvasSize();
    const panned = clampPan(zoom.value.x + dx, zoom.value.y + dy, zoom.value.scale, width, height);
    zoom.value = { ...zoom.value, ...panned };
}

/** Select the next entity, cycling through the frame, for keyboard users. */
function cycleSelection(): void {
    const frame = frameRef.value;
    if (!frame || frame.entities.length === 0) {
        return;
    }
    const current = entityRef.value;
    const index = current ? frame.entities.indexOf(current) : -1;
    const next = frame.entities[(index + 1) % frame.entities.length] ?? null;
    if (props.frame === undefined) {
        store.selectedEntity = next;
    } else {
        localSelected.value = next;
    }
}

/** Clear the selection on the primary or compare canvas. */
function clearSelection(): void {
    if (props.frame === undefined) {
        store.selectedEntity = null;
    } else {
        localSelected.value = null;
    }
}

/** Keyboard parity for the pointer-only zoom, pan, and selection. */
function handleKeydown(event: KeyboardEvent): void {
    switch (event.key) {
        case "+":
        case "=":
            zoomBy(1.2);
            break;
        case "-":
        case "_":
            zoomBy(1 / 1.2);
            break;
        case "ArrowLeft":
            panBy(40, 0);
            break;
        case "ArrowRight":
            panBy(-40, 0);
            break;
        case "ArrowUp":
            panBy(0, 40);
            break;
        case "ArrowDown":
            panBy(0, -40);
            break;
        case "0":
            resetZoom();
            break;
        case "Enter":
            cycleSelection();
            break;
        case "Escape":
            clearSelection();
            break;
        default:
            return;
    }
    // Keep the app-wide step shortcuts from firing while the canvas has focus.
    event.preventDefault();
    event.stopPropagation();
}

onMounted(() => {
    const canvas = canvasEl.value;
    if (!canvas) {
        return;
    }

    // Acquire the 2D context once and size the canvas for the pixel ratio.
    ctx = canvas.getContext("2d");
    resizeCanvas();

    // Keep the canvas sized correctly when the container changes size.
    resizeObserver = new ResizeObserver(() => resizeCanvas());
    resizeObserver.observe(canvas);

    // Start the one-and-only render loop.
    renderLoop();
});

onBeforeUnmount(() => {
    cancelAnimationFrame(rafId);
    resizeObserver?.disconnect();
});
</script>

<template>
    <div class="visual-container" :aria-busy="busy ?? false">
        <canvas
            ref="canvasEl"
            class="visual-canvas"
            :style="canvasStyle"
            tabindex="0"
            role="application"
            :aria-label="
                `Visualization: ${frameRef?.description ?? 'No algorithm loaded'}. Use plus and minus to zoom, arrow keys to pan, 0 to reset, Enter to select. ${props.label ?? ''}`.trim()
            "
            @mousemove="handleMouseMove"
            @mouseleave="handleMouseLeave"
            @click="handleClick"
            @dblclick="resetZoom"
            @wheel="handleWheel"
            @keydown="handleKeydown"
            @touchstart="handleTouchStart"
            @touchmove="handleTouchMove"
            @touchend="handleTouchEnd"
        ></canvas>

        <!-- The floating info card follows the cursor over the hovered entity. -->
        <TooltipOverlay :entity="hoveredEntity" :mouse-x="mousePos.x" :mouse-y="mousePos.y" />
    </div>
</template>

<style scoped>
.visual-container {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    background: var(--color-bg-canvas);
}

.visual-canvas {
    display: block;
    width: 100%;
    height: 100%;
    transform-origin: 0 0;
    touch-action: none;
}

.visual-canvas:focus-visible {
    outline: 2px solid var(--state-active-bg);
    outline-offset: -2px;
}
</style>
