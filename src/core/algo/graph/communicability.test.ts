import { describe, expect, it } from "vitest";
import mod from "./communicability";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

/** Independent, unscaled Taylor series for exp(A), used as an oracle. */
function directExpmRowSums(edges: Array<[string, string]>): Map<string, number> {
    const labels = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const a = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (const [u, v] of edges) {
        const i = index.get(u)!;
        const j = index.get(v)!;
        a[i]![j] = 1;
        a[j]![i] = 1;
    }
    let term: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    );
    const sum = term.map((row) => [...row]);
    for (let k = 1; k <= 80; k += 1) {
        const next = Array.from({ length: n }, () => new Array<number>(n).fill(0));
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                let value = 0;
                for (let l = 0; l < n; l += 1) value += term[i]![l]! * a[l]![j]!;
                next[i]![j] = value / k;
            }
        }
        term = next;
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) sum[i]![j]! += term[i]![j]!;
        }
    }
    return new Map(labels.map((label, i) => [label, sum[i]!.reduce((s, v) => s + v, 0)]));
}

describe("Communicability Centrality", () => {
    it("matches an independent unscaled Taylor series on the default graph", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta;
        const labels = meta["labels"] as string[];
        const centrality = meta["centrality"] as number[];
        const oracle = directExpmRowSums(input.edges);
        labels.forEach((label, i) => {
            expect(centrality[i]).toBeCloseTo(oracle.get(label)!, 6);
        });
    });

    it("matches the closed form on a star", () => {
        for (const m of [2, 3]) {
            const edges: Array<[string, string]> = [];
            for (let i = 0; i < m; i += 1) edges.push(["C", `L${i}`]);
            const frames = [...mod.run({ edges })];
            const meta = frames[frames.length - 1]!.meta;
            const labels = meta["labels"] as string[];
            const centrality = meta["centrality"] as number[];
            const root = Math.sqrt(m);
            const center = Math.cosh(root) + root * Math.sinh(root);
            const leaf = Math.cosh(root) + Math.sinh(root) / root;
            expect(centrality[labels.indexOf("C")]).toBeCloseTo(center, 6);
            for (let i = 0; i < m; i += 1) {
                expect(centrality[labels.indexOf(`L${i}`)]).toBeCloseTo(leaf, 6);
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
