/**
 * minimum-sum-cut.test.ts – Exhaustive permutation oracle and structural checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./minimum-sum-cut";

type Frames = ReturnType<typeof framesOf>;

function framesOf(input: unknown) {
    return [...mod.run(input)];
}

function checkFrameShape(frames: Frames) {
    const lines = mod.pseudocode?.length ?? 0;
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.layout).toBe(mod.visualType);
        referenced.add(frame.codeLineNumber as number);
        const ids = new Set(frame.entities.map((e) => e.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
}

function baseGraph(): { labels: string[]; edges: Array<[string, string]> } {
    const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const v of neighbors) {
            const key = [u, v].sort().join("|");
            if (!seen.has(key)) {
                seen.add(key);
                edges.push([u, v]);
            }
        }
    }
    return { labels, edges };
}

function sumCutOf(order: string[], edges: Array<[string, string]>): number {
    let total = 0;
    for (let i = 1; i <= order.length; i += 1) {
        const prefix = new Set(order.slice(0, i));
        for (const [u, v] of edges) {
            if (prefix.has(u) !== prefix.has(v)) total += 1;
        }
    }
    return total;
}

function bruteForceMinimum(labels: string[], edges: Array<[string, string]>): number {
    let best = Number.POSITIVE_INFINITY;
    const used = new Array<boolean>(labels.length).fill(false);
    const current: string[] = [];
    const walk = () => {
        if (current.length === labels.length) {
            best = Math.min(best, sumCutOf(current, edges));
            return;
        }
        for (let i = 0; i < labels.length; i += 1) {
            if (used[i]) continue;
            used[i] = true;
            current.push(labels[i] as string);
            walk();
            current.pop();
            used[i] = false;
        }
    };
    walk();
    return best;
}

describe("Minimum Sum Cut", () => {
    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(5);
        checkFrameShape(frames);
    });

    it("is deterministic", () => {
        const a = framesOf(mod.defaultInput).at(-1);
        const b = framesOf(mod.defaultInput).at(-1);
        expect(a?.meta.bestOrder).toBe(b?.meta.bestOrder);
        expect(a?.meta.bestCost).toBe(b?.meta.bestCost);
    });

    it("matches the exhaustive permutation oracle", () => {
        const { labels, edges } = baseGraph();
        const final = framesOf(mod.defaultInput).at(-1);
        expect(Number(final?.meta.bestCost)).toBe(bruteForceMinimum(labels, edges));
    });

    it("returns an ordering whose summed cuts equal the reported cost", () => {
        const { edges } = baseGraph();
        const final = framesOf(mod.defaultInput).at(-1);
        const order = String(final?.meta.bestOrder).split(",");
        expect(sumCutOf(order, edges)).toBe(Number(final?.meta.bestCost));
        const cuts = String(final?.meta.cutSequence).split(",").map(Number);
        expect(cuts.reduce((sum, value) => sum + value, 0)).toBe(Number(final?.meta.bestCost));
    });
});
