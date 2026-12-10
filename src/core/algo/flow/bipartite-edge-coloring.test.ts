import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./bipartite-edge-coloring";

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

interface Task {
    left: string[];
    right: string[];
    edges: Array<[string, string]>;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Read the final coloring back from the last frame's edge labels. */
function coloringOf(frames: VisualFrame[], task: Task): Map<string, number> {
    const final = frames.at(-1) as VisualFrame;
    const colors = new Map<string, number>();
    for (const [u, v] of task.edges) {
        const edge = final.edges.find(
            (e) => e.sourceId === `node-L-${u}` && e.targetId === `node-R-${v}`,
        );
        expect(edge).toBeDefined();
        const match = /^c(\d+)$/.exec(edge?.label ?? "");
        expect(match).not.toBeNull();
        colors.set(`${u}|${v}`, Number(match?.[1]));
    }
    return colors;
}

function isProper(task: Task, colors: Map<string, number>): boolean {
    const atVertex = new Map<string, number[]>();
    for (const [u, v] of task.edges) {
        const c = colors.get(`${u}|${v}`) as number;
        atVertex.set(u, [...(atVertex.get(u) ?? []), c]);
        atVertex.set(v, [...(atVertex.get(v) ?? []), c]);
    }
    return [...atVertex.values()].every((list) => new Set(list).size === list.length);
}

function deltaOf(task: Task): number {
    const degree = new Map<string, number>();
    for (const [u, v] of task.edges) {
        degree.set(u, (degree.get(u) ?? 0) + 1);
        degree.set(v, (degree.get(v) ?? 0) + 1);
    }
    return Math.max(1, ...degree.values());
}

function taskFrom(input: Record<string, unknown>): Task {
    return {
        left: input.left as string[],
        right: input.right as string[],
        edges: input.edges as Array<[string, string]>,
    };
}

describe("Bipartite Edge Coloring", () => {
    it("produces a proper Δ-coloring of K3,3", () => {
        const task = taskFrom(mod.defaultInput as Record<string, unknown>);
        const frames = collect(mod.defaultInput);
        const colors = coloringOf(frames, task);
        expect(isProper(task, colors)).toBe(true);
        expect(new Set(colors.values()).size).toBe(deltaOf(task));
    });

    it("produces a proper Δ-coloring on random bipartite graphs", () => {
        let seed = 24680;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 25; trial += 1) {
            const left = Array.from({ length: 2 + (rand() % 2) }, (_, i) => `L${i}`);
            const right = Array.from({ length: 2 + (rand() % 2) }, (_, i) => `R${i}`);
            const edges: Array<[string, string]> = [];
            for (const u of left) {
                for (const v of right) {
                    if (rand() % 100 < 55) edges.push([u, v]);
                }
            }
            if (edges.length === 0) continue;
            const task: Task = { left, right, edges };
            const frames = collect(task);
            const colors = coloringOf(frames, task);
            expect(isProper(task, colors)).toBe(true);
            expect(new Set(colors.values()).size).toBeLessThanOrEqual(deltaOf(task));
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(mod.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(mod.defaultInput)));
    });
});
