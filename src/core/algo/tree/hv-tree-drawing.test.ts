import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./hv-tree-drawing";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

const UNIT = 40;

interface Task {
    parentMap: Record<string, string | null>;
    ids: string[];
}

interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function positionsOf(frames: VisualFrame[]): Map<string, [number, number]> {
    const raw = frames.at(-1)?.meta["positions"] as Record<string, string>;
    const out = new Map<string, [number, number]>();
    for (const [id, value] of Object.entries(raw)) {
        const [x, y] = value.split(",").map(Number) as [number, number];
        out.set(id, [x, y]);
    }
    return out;
}

function childrenOf(task: Task): Map<string, string[]> {
    const children = new Map<string, string[]>(task.ids.map((id) => [id, []]));
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null && children.has(parent)) children.get(parent)!.push(id);
    }
    for (const kids of children.values()) kids.sort();
    return children;
}

function subtreeBox(
    id: string,
    children: Map<string, string[]>,
    pos: Map<string, [number, number]>,
): Box {
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    const visit = (u: string): void => {
        const [x, y] = pos.get(u) as [number, number];
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x + UNIT);
        maxY = Math.max(maxY, y + UNIT);
        for (const child of children.get(u) ?? []) visit(child);
    };
    visit(id);
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** Structural oracle: disjoint node boxes and alternating bounding-box packing. */
function checkDrawing(task: Task, frames: VisualFrame[]): void {
    const pos = positionsOf(frames);
    const children = childrenOf(task);
    const ids = task.ids;
    expect(pos.size).toBe(ids.length);

    for (let i = 0; i < ids.length; i += 1) {
        for (let j = i + 1; j < ids.length; j += 1) {
            const [x1, y1] = pos.get(ids[i]!) as [number, number];
            const [x2, y2] = pos.get(ids[j]!) as [number, number];
            const overlap = x1 < x2 + UNIT && x2 < x1 + UNIT && y1 < y2 + UNIT && y2 < y1 + UNIT;
            expect(overlap).toBe(false);
        }
    }

    const depth = new Map<string, number>();
    const root = ids.find((id) => (task.parentMap[id] ?? null) === null) ?? ids[0]!;
    const walk = (u: string, d: number): void => {
        depth.set(u, d);
        for (const child of children.get(u) ?? []) walk(child, d + 1);
    };
    walk(root, 0);

    for (const u of ids) {
        const kids = children.get(u) ?? [];
        if (kids.length === 0) continue;
        const [px, py] = pos.get(u) as [number, number];
        const boxes = kids.map((child) => subtreeBox(child, children, pos));
        const d = depth.get(u) ?? 0;
        if (d % 2 === 0) {
            for (let i = 0; i < boxes.length; i += 1) {
                const box = boxes[i] as Box;
                expect(box.y).toBeCloseTo(py + UNIT, 6);
                if (i > 0) {
                    const prev = boxes[i - 1] as Box;
                    expect(box.x).toBeGreaterThanOrEqual(prev.x + prev.w);
                }
            }
            const minX = Math.min(...boxes.map((box) => box.x));
            const maxX = Math.max(...boxes.map((box) => box.x + box.w));
            expect(px + UNIT / 2).toBeCloseTo((minX + maxX) / 2, 6);
        } else {
            for (let i = 0; i < boxes.length; i += 1) {
                const box = boxes[i] as Box;
                expect(box.x).toBeCloseTo(px + UNIT, 6);
                if (i > 0) {
                    const prev = boxes[i - 1] as Box;
                    expect(box.y).toBeGreaterThanOrEqual(prev.y + prev.h);
                }
            }
            const minY = Math.min(...boxes.map((box) => box.y));
            const maxY = Math.max(...boxes.map((box) => box.y + box.h));
            expect(py + UNIT / 2).toBeCloseTo((minY + maxY) / 2, 6);
        }
    }
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(VALID.has(entity.state)).toBe(true);
            expect(Number.isFinite(entity.x)).toBe(true);
            expect(Number.isFinite(entity.y)).toBe(true);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(VALID.has(edge.state)).toBe(true);
        }
    });
}

describe("HV Tree Drawing", () => {
    it("produces non-overlapping alternating boxes for the default tree", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        checkDrawing(mod.defaultInput as Task, frames);
    });

    it("keeps the alternating rule on a path and on a star", () => {
        const path: Task = {
            parentMap: { "1": "0", "2": "1", "3": "2" },
            ids: ["0", "1", "2", "3"],
        };
        const star: Task = {
            parentMap: { b: "a", c: "a", d: "a", e: "a" },
            ids: ["a", "b", "c", "d", "e"],
        };
        for (const task of [path, star]) {
            const frames = collect(task);
            checkFrames(frames);
            checkDrawing(task, frames);
        }
    });

    it("places the parent one unit above or left of its children", () => {
        const frames = collect(mod.defaultInput);
        const pos = positionsOf(frames);
        const [ax, ay] = pos.get("A") as [number, number];
        const [bx, by] = pos.get("B") as [number, number];
        expect(ay + UNIT).toBeCloseTo(by, 6);
        expect(ax + UNIT / 2).toBeCloseTo((bx + UNIT + (pos.get("C") as [number, number])[0] + UNIT) / 2, 6);
    });

    it("references every pseudocode line", () => {
        const lines = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(mod.defaultInput)));
    });
});
