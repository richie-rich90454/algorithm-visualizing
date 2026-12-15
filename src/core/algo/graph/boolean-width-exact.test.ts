import { describe, expect, it } from "vitest";
import mod from "./boolean-width-exact";
import type { VisualFrame } from "@/types";

interface FrameMeta {
    best?: number;
    bestOrder?: string;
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

function oracleBooleanWidth(edges: Array<[string, string]>): number {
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
    let best = Number.POSITIVE_INFINITY;
    const permutation = Array.from({ length: n }, (_, i) => i);
    const generate = (k: number): void => {
        if (k === n) {
            let orderingMax = 0;
            for (let length = 0; length <= n; length += 1) {
                const prefix = new Set(permutation.slice(0, length));
                const views = new Set<string>();
                for (let v = 0; v < n; v += 1) {
                    if (prefix.has(v)) continue;
                    const view = adjacency[v]!
                        .filter((w) => prefix.has(w))
                        .sort((a, b) => a - b)
                        .join(",");
                    views.add(view);
                }
                const dimension = views.size === 0 ? 0 : Math.log2(views.size);
                orderingMax = Math.max(orderingMax, dimension);
            }
            best = Math.min(best, orderingMax);
            return;
        }
        for (let i = k; i < n; i += 1) {
            [permutation[k], permutation[i]] = [permutation[i]!, permutation[k]!];
            generate(k + 1);
            [permutation[k], permutation[i]] = [permutation[i]!, permutation[k]!];
        }
    };
    generate(0);
    return best;
}

function widthOfOrder(edges: Array<[string, string]>, order: string[]): number {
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
    let orderingMax = 0;
    for (let length = 0; length <= n; length += 1) {
        const prefix = new Set(order.slice(0, length).map((label) => index.get(label)!));
        const views = new Set<string>();
        for (let v = 0; v < n; v += 1) {
            if (prefix.has(v)) continue;
            views.add(
                adjacency[v]!
                    .filter((w) => prefix.has(w))
                    .sort((a, b) => a - b)
                    .join(","),
            );
        }
        orderingMax = Math.max(orderingMax, views.size === 0 ? 0 : Math.log2(views.size));
    }
    return orderingMax;
}

describe("Boolean-Width (Exact)", () => {
    it("matches an independent permutation oracle", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        expect(meta.best).toBeCloseTo(oracleBooleanWidth(input.edges), 10);
    });

    it("reports an ordering that attains the optimum", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const order = meta.bestOrder ? meta.bestOrder.split(",") : [];
        expect(order.length).toBe(new Set(input.edges.flatMap(([a, b]) => [a, b])).size);
        expect(widthOfOrder(input.edges, order)).toBeCloseTo(meta.best!, 10);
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
