/** eden-growth-cluster.test.ts - Connectivity, one-cell growth, determinism. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./eden-growth-cluster";

type Cell = [number, number];

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function clusterOf(frame: VisualFrame): Set<string> {
    const out = new Set<string>();
    for (const e of frame.entities) {
        if (e.metadata["boundary"] === true) continue;
        out.add(`${Number(e.metadata["cellRow"])},${Number(e.metadata["cellCol"])}`);
    }
    return out;
}

function connected(cells: Set<string>): boolean {
    if (cells.size === 0) return false;
    const first = [...cells][0]!;
    const seen = new Set<string>([first]);
    const stack: Cell[] = [first.split(",").map(Number) as Cell];
    while (stack.length > 0) {
        const [r, c] = stack.pop()!;
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Cell[]) {
            const key = `${r + dr},${c + dc}`;
            if (cells.has(key) && !seen.has(key)) {
                seen.add(key);
                stack.push([r + dr, c + dc]);
            }
        }
    }
    return seen.size === cells.size;
}

function adjacent(a: Cell, b: Cell): boolean {
    return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
}

function shape(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.meta).toBeDefined();
    });
    const lines = new Set(fs.map((f) => f.codeLineNumber));
    for (let i = 0; i < pc.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("Eden Growth Cluster", () => {
    it("grows one adjacent cell at a time and stays connected", () => {
        const fs = frames({ steps: 40, seed: 7 });
        shape(fs);
        let previous = clusterOf(fs[0]!);
        expect(previous.size).toBe(1);
        for (const frame of fs.slice(1)) {
            const current = clusterOf(frame);
            if (current.size === previous.size) continue;
            expect(current.size).toBe(previous.size + 1);
            const added = [...current].filter((k) => !previous.has(k));
            expect(added.length).toBe(1);
            const cell = added[0]!.split(",").map(Number) as Cell;
            const neighbors = [...previous].map((k) => k.split(",").map(Number) as Cell);
            expect(neighbors.some((n) => adjacent(n, cell))).toBe(true);
            expect(connected(current)).toBe(true);
            previous = current;
        }
        const final = fs[fs.length - 1]!;
        expect(final.meta["size"]).toBe(41);
        expect(connected(clusterOf(final))).toBe(true);
    });

    it("is deterministic for a fixed seed and differs across seeds", () => {
        const a = frames({ steps: 30, seed: 12345 });
        const b = frames({ steps: 30, seed: 12345 });
        const c = frames({ steps: 30, seed: 999 });
        const ids = (fs: VisualFrame[]): string[] =>
            fs[fs.length - 1]!.entities
                .filter((e) => e.metadata["boundary"] !== true)
                .map((e) => e.id)
                .sort();
        expect(ids(a)).toEqual(ids(b));
        expect(ids(a)).not.toEqual(ids(c));
    });

    it("keeps every boundary cell adjacent to the cluster", () => {
        const fs = frames({ steps: 25, seed: 3 });
        const final = fs[fs.length - 1]!;
        const cluster = [...clusterOf(final)].map((k) => k.split(",").map(Number) as Cell);
        for (const e of final.entities) {
            if (e.metadata["boundary"] !== true) continue;
            const cell: Cell = [Number(e.metadata["cellRow"]), Number(e.metadata["cellCol"])];
            expect(cluster.some((c) => adjacent(c, cell))).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const g = mod.run(mod.defaultInput);
        for (const _f of g) {
            // drain
        }
        expect(g.next().done).toBe(true);
    });
});
