import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./radial-tree-layout";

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

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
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

interface Task {
    parentMap: Record<string, string | null>;
    ids: string[];
}

const TASK: Task = mod.defaultInput as Task;

function childrenOf(task: Task): Map<string, string[]> {
    const children = new Map<string, string[]>(task.ids.map((id) => [id, []]));
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null && children.has(parent)) {
            children.get(parent)!.push(id);
        }
    }
    return children;
}

function leafCounts(task: Task): Map<string, number> {
    const children = childrenOf(task);
    const root = task.ids.find((id) => (task.parentMap[id] ?? null) === null) ?? task.ids[0]!;
    const counts = new Map<string, number>();
    const visit = (u: string): number => {
        const kids = children.get(u) ?? [];
        const value = kids.length === 0 ? 1 : kids.reduce((sum, child) => sum + visit(child), 0);
        counts.set(u, value);
        return value;
    };
    visit(root);
    return counts;
}

describe("Radial Tree Layout", () => {
    it("partitions each parent span proportionally to leaf counts", () => {
        const frames = [...mod.run(TASK)];
        checkFrames(frames);
        const counts = leafCounts(TASK);
        const children = childrenOf(TASK);
        const spans = new Map<string, [number, number]>();
        for (const frame of frames) {
            if (frame.codeLineNumber !== 2) {
                continue;
            }
            const vertex = String(frame.meta["vertex"]);
            const lo = Number(frame.meta["spanStart"]);
            const hi = Number(frame.meta["spanEnd"]);
            spans.set(vertex, [lo, hi]);
            const kids = children.get(vertex) ?? [];
            if (kids.length === 0) {
                continue;
            }
            const total = kids.reduce((sum, child) => sum + (counts.get(child) ?? 1), 0);
            let cursor = lo;
            for (const child of kids) {
                const share = ((hi - lo) * (counts.get(child) ?? 1)) / total;
                const childSpan = spans.get(child);
                if (childSpan) {
                    expect(childSpan[0]).toBeCloseTo(cursor, 9);
                    expect(childSpan[1]).toBeCloseTo(cursor + share, 9);
                }
                cursor += share;
            }
            expect(cursor).toBeCloseTo(hi, 9);
        }
        expect(spans.get(TASK.ids[0]!)).toEqual([0, Math.PI * 2]);
    });

    it("places nodes on rings and converts polar coordinates correctly", () => {
        const frames = [...mod.run(TASK)];
        let ring = 0;
        for (const frame of frames) {
            if (frame.codeLineNumber === 3) {
                const depth = Number(frame.meta["depth"]);
                const radius = Number(frame.meta["radius"]);
                if (depth === 1) {
                    ring = radius;
                }
                expect(radius).toBe(depth * (depth === 1 ? radius : ring || 60));
            }
            if (frame.codeLineNumber === 4) {
                const angle = Number(frame.meta["angle"]);
                const radius = Number(frame.meta["radius"]);
                const x = Number(frame.meta["x"]);
                const y = Number(frame.meta["y"]);
                expect(x).toBeCloseTo(radius * Math.cos(angle), 3);
                expect(y).toBeCloseTo(radius * Math.sin(angle), 3);
                const lo = 0;
                const hi = Math.PI * 2;
                expect(angle).toBeGreaterThanOrEqual(lo);
                expect(angle).toBeLessThanOrEqual(hi);
            }
        }
        expect(ring).toBeGreaterThan(0);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length);
    });

    it("terminates on a cyclic parent map", () => {
        const frames = [...mod.run({ parentMap: { A: "B", B: "A" }, ids: ["A", "B"] })];
        expect(frames.length).toBeGreaterThan(0);
        expect(JSON.stringify(frames)).toBe(
            JSON.stringify([...mod.run({ parentMap: { A: "B", B: "A" }, ids: ["A", "B"] })]),
        );
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
