import { describe, expect, it } from "vitest";
import mod from "./vertex-integrity-exact";
import type { VisualFrame } from "@/types";

interface FrameMeta {
    best?: number;
    bestMask?: number;
    bestSet?: string;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function oracleIntegrity(edges: Array<[string, string]>): {
    best: number;
    mask: number;
    labels: string[];
} {
    const labels = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const adjacency: number[][] = Array.from({ length: n }, () => []);
    for (const [a, b] of edges) {
        const i = index.get(a)!;
        const j = index.get(b)!;
        adjacency[i]!.push(j);
        adjacency[j]!.push(i);
    }
    let best = n;
    let mask = 0;
    for (let s = 0; s < 1 << n; s += 1) {
        const parent = Array.from({ length: n }, (_, v) => v);
        const find = (x: number): number => {
            let root = x;
            while (parent[root] !== root) root = parent[root]!;
            while (parent[x] !== root) {
                const next = parent[x]!;
                parent[x] = root;
                x = next;
            }
            return root;
        };
        for (let v = 0; v < n; v += 1) {
            if ((s & (1 << v)) !== 0) continue;
            for (const w of adjacency[v]!) {
                if (w < v || (s & (1 << w)) !== 0) continue;
                const rv = find(v);
                const rw = find(w);
                if (rv !== rw) parent[rv] = rw;
            }
        }
        const sizes = new Map<number, number>();
        let removed = 0;
        for (let v = 0; v < n; v += 1) {
            if ((s & (1 << v)) !== 0) {
                removed += 1;
                continue;
            }
            const root = find(v);
            sizes.set(root, (sizes.get(root) ?? 0) + 1);
        }
        const largest = sizes.size === 0 ? 0 : Math.max(...sizes.values());
        const score = removed + largest;
        if (score < best) {
            best = score;
            mask = s;
        }
    }
    return { best, mask, labels };
}

describe("Vertex Integrity (Exact)", () => {
    it("matches an independent union-find oracle", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = oracleIntegrity(input.edges);
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        expect(meta.best).toBe(expected.best);
        expect(meta.bestMask).toBe(expected.mask);
    });

    it("reports a minimizing set whose score equals the optimum", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const expected = oracleIntegrity(input.edges);
        const chosen = meta.bestSet ? meta.bestSet.split(",") : [];
        expect(chosen.length).toBe(expected.mask.toString(2).split("1").length - 1);
        expect(chosen.length + largestAfter(input.edges, chosen)).toBe(meta.best);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

function largestAfter(edges: Array<[string, string]>, removed: string[]): number {
    const labels = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
    const gone = new Set(removed);
    const adjacency = new Map<string, string[]>(labels.map((label) => [label, []]));
    for (const [a, b] of edges) {
        adjacency.get(a)!.push(b);
        adjacency.get(b)!.push(a);
    }
    const seen = new Set<string>();
    let largest = 0;
    for (const start of labels) {
        if (gone.has(start) || seen.has(start)) continue;
        let size = 0;
        const stack = [start];
        seen.add(start);
        while (stack.length > 0) {
            const v = stack.pop()!;
            size += 1;
            for (const w of adjacency.get(v)!) {
                if (!gone.has(w) && !seen.has(w)) {
                    seen.add(w);
                    stack.push(w);
                }
            }
        }
        largest = Math.max(largest, size);
    }
    return largest;
}
