/**
 * felzenszwalb-graph-segmentation.test.ts – independent naive segmentation
 * oracle, partition properties, frame shape, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./felzenszwalb-graph-segmentation";
import type { VisualFrame } from "@/types";

type Image = number[][];
interface Edge {
    a: number;
    b: number;
    weight: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalLabels(frames: VisualFrame[]): number[][] {
    return frames[frames.length - 1]?.meta["labels"] as number[][];
}

function buildEdges(image: Image): Edge[] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const edges: Edge[] = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const index = r * cols + c;
            const value = image[r]?.[c] ?? 0;
            if (c + 1 < cols) edges.push({ a: index, b: index + 1, weight: Math.abs(value - (image[r]?.[c + 1] ?? 0)) });
            if (r + 1 < rows) edges.push({ a: index, b: index + cols, weight: Math.abs(value - (image[r + 1]?.[c] ?? 0)) });
        }
    }
    edges.sort(
        (p, q) =>
            p.weight - q.weight ||
            Math.min(p.a, p.b) - Math.min(q.a, q.b) ||
            Math.max(p.a, p.b) - Math.max(q.a, q.b),
    );
    return edges;
}

/** Straightforward reference implementation with explicit relabeling. */
function naive(image: Image, k: number, minSize: number): number[][] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const n = rows * cols;
    const edges = buildEdges(image);
    const comp = Array.from({ length: n }, (_, i) => i);
    const internal = new Map<number, number>();

    const count = (label: number): number => comp.filter((value) => value === label).length;

    for (const edge of edges) {
        const ca = comp[edge.a] as number;
        const cb = comp[edge.b] as number;
        if (ca === cb) continue;
        const sizeA = count(ca);
        const sizeB = count(cb);
        const intA = internal.get(ca) ?? 0;
        const intB = internal.get(cb) ?? 0;
        if (edge.weight <= Math.min(intA + k / sizeA, intB + k / sizeB)) {
            for (let i = 0; i < n; i += 1) if (comp[i] === cb) comp[i] = ca;
            internal.set(ca, Math.max(intA, intB, edge.weight));
        }
    }

    for (;;) {
        const info = new Map<number, { min: number; count: number }>();
        comp.forEach((root, index) => {
            const entry = info.get(root) ?? { min: index, count: 0 };
            entry.min = Math.min(entry.min, index);
            entry.count += 1;
            info.set(root, entry);
        });
        if (info.size <= 1) break;
        const small = [...info.entries()]
            .filter(([, entry]) => entry.count < minSize)
            .sort((p, q) => p[1].min - q[1].min)[0];
        if (!small) break;
        const smallRoot = small[0];
        let best: Edge | null = null;
        let bestOther = -1;
        let bestOtherMin = Number.POSITIVE_INFINITY;
        for (const edge of edges) {
            const ca = comp[edge.a] as number;
            const cb = comp[edge.b] as number;
            if (ca === cb) continue;
            const other = ca === smallRoot ? cb : cb === smallRoot ? ca : -1;
            if (other < 0) continue;
            const otherMin = info.get(other)?.min ?? other;
            if (
                best === null ||
                edge.weight < best.weight ||
                (edge.weight === best.weight && otherMin < bestOtherMin)
            ) {
                best = edge;
                bestOther = other;
                bestOtherMin = otherMin;
            }
        }
        if (!best) break;
        for (let i = 0; i < n; i += 1) if (comp[i] === smallRoot) comp[i] = bestOther;
    }

    const canonical = new Map<number, number>();
    const labels: number[][] = [];
    for (let r = 0; r < rows; r += 1) {
        const line: number[] = [];
        for (let c = 0; c < cols; c += 1) {
            const root = comp[r * cols + c] as number;
            if (!canonical.has(root)) canonical.set(root, canonical.size);
            line.push(canonical.get(root) as number);
        }
        labels.push(line);
    }
    return labels;
}

function checkFrames(frames: VisualFrame[], image: Image): void {
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(image.length * (image[0]?.length ?? 0));
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
}

describe("FelzenszwalbGraphSegmentation", () => {
    it("matches the naive reference implementation", () => {
        const image = (mod.defaultInput as { image: Image }).image;
        const cases = [
            { image, k: 12, minSize: 2 },
            { image, k: 4, minSize: 1 },
            { image, k: 30, minSize: 3 },
        ];
        for (const input of cases) {
            const frames = collect(input);
            checkFrames(frames, image);
            expect(finalLabels(frames)).toEqual(naive(input.image, input.k, input.minSize));
        }
    });

    it("keeps components connected and above the minimum size", () => {
        const image = (mod.defaultInput as { image: Image }).image;
        const minSize = (mod.defaultInput as { minSize: number }).minSize;
        const labels = finalLabels(collect(mod.defaultInput));
        const rows = labels.length;
        const cols = labels[0]?.length ?? 0;

        const sizes = new Map<number, number>();
        for (const row of labels) for (const label of row) sizes.set(label, (sizes.get(label) ?? 0) + 1);
        for (const size of sizes.values()) {
            expect(size).toBeGreaterThanOrEqual(minSize);
        }

        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const label = labels[r]?.[c];
                const seen = new Set<string>([`${r},${c}`]);
                const stack = [[r, c]];
                while (stack.length > 0) {
                    const [cr, cc] = stack.pop() as [number, number];
                    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][]) {
                        const nr = cr + dr;
                        const nc = cc + dc;
                        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                        if (labels[nr]?.[nc] !== label) continue;
                        const key = `${nr},${nc}`;
                        if (seen.has(key)) continue;
                        seen.add(key);
                        stack.push([nr, nc]);
                    }
                }
                expect(seen.size).toBe(sizes.get(label as number));
            }
        }
    });

    it("separates two constant regions with a strong boundary", () => {
        const image: Image = [
            [0, 0, 0, 0, 9, 9],
            [0, 0, 0, 0, 9, 9],
            [0, 0, 0, 0, 9, 9],
            [0, 0, 0, 0, 9, 9],
        ];
        const labels = finalLabels(collect({ image, k: 5, minSize: 1 }));
        expect(new Set(labels.flat()).size).toBe(2);
        const left = new Set(labels[0]?.slice(0, 4));
        const right = new Set(labels[0]?.slice(4));
        expect(left.size).toBe(1);
        expect(right.size).toBe(1);
        expect([...left][0]).not.toBe([...right][0]);
    });

    it("terminates cleanly and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
