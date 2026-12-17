import { describe, expect, it } from "vitest";
import mod from "./vertex-arboricity";
import type { VisualFrame } from "@/types";

interface FrameMeta {
    arboricity?: number;
    colors?: number[];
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
        expect(frame.meta).toBeDefined();
    });
}

function bruteForceArboricity(edges: Array<[string, string]>): {
    value: number;
    coloring: number[];
} {
    const labels = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const pairs = edges.map(([a, b]) => [index.get(a)!, index.get(b)!] as [number, number]);
    const forest = (coloring: number[], color: number): boolean => {
        const vertices = coloring.map((c, v) => (c === color ? v : -1)).filter((v) => v >= 0);
        if (vertices.length === 0) return true;
        const set = new Set(vertices);
        let edgeCount = 0;
        for (const [a, b] of pairs) {
            if (set.has(a) && set.has(b)) edgeCount += 1;
        }
        const parent = new Map<number, number>(vertices.map((v) => [v, v]));
        const find = (x: number): number => {
            let root = x;
            while (parent.get(root) !== root) root = parent.get(root)!;
            return root;
        };
        for (const [a, b] of pairs) {
            if (!set.has(a) || !set.has(b)) continue;
            const ra = find(a);
            const rb = find(b);
            if (ra !== rb) parent.set(ra, rb);
        }
        const components = new Set(vertices.map((v) => find(v))).size;
        return edgeCount === vertices.length - components;
    };
    for (let k = 1; k <= n; k += 1) {
        const coloring = new Array<number>(n).fill(0);
        const total = k ** n;
        for (let code = 0; code < total; code += 1) {
            let value = code;
            for (let v = 0; v < n; v += 1) {
                coloring[v] = value % k;
                value = Math.floor(value / k);
            }
            let valid = true;
            for (let color = 0; color < k && valid; color += 1) {
                if (!forest(coloring, color)) valid = false;
            }
            if (valid) return { value: k, coloring: [...coloring] };
        }
    }
    return { value: n, coloring: new Array<number>(n).fill(0) };
}

describe("Vertex Arboricity", () => {
    it("matches an exhaustive search over all colorings", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = bruteForceArboricity(input.edges);
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        expect(meta.arboricity).toBe(expected.value);
        expect(meta.colors).toBeDefined();
        expect(new Set(meta.colors).size).toBe(expected.value);
    });

    it("returns a partition whose every color class is a forest", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const labels = [...new Set(input.edges.flatMap(([a, b]) => [a, b]))].sort();
        const coloring = meta.colors!;
        for (let color = 0; color < Math.max(...coloring) + 1; color += 1) {
            const vertices = labels.filter((_, v) => coloring[v] === color);
            const set = new Set(vertices);
            const edges = input.edges.filter(([a, b]) => set.has(a) && set.has(b)).length;
            const parent = new Map(vertices.map((v) => [v, v]));
            const find = (x: string): string => {
                let root = x;
                while (parent.get(root) !== root) root = parent.get(root)!;
                return root;
            };
            for (const [a, b] of input.edges) {
                if (!set.has(a) || !set.has(b)) continue;
                const ra = find(a);
                const rb = find(b);
                if (ra !== rb) parent.set(ra, rb);
            }
            const components = new Set(vertices.map((v) => find(v))).size;
            expect(edges).toBe(vertices.length - components);
        }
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
