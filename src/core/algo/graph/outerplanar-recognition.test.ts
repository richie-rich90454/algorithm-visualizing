import { describe, expect, it } from "vitest";
import mod from "./outerplanar-recognition";

interface FrameLike {
    stepNumber: number;
    entities: unknown[];
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

function collect(input: unknown): FrameLike[] {
    const frames: FrameLike[] = [];
    for (const frame of mod.run(input)) frames.push(frame as FrameLike);
    return frames;
}

function edgePairs(graph: Record<string, string[]>): Array<[string, string]> {
    const seen = new Set<string>();
    const pairs: Array<[string, string]> = [];
    for (const [u, list] of Object.entries(graph)) {
        for (const v of list) {
            if (u === v) continue;
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (!seen.has(key)) {
                seen.add(key);
                pairs.push(u < v ? [u, v] : [v, u]);
            }
        }
    }
    return pairs;
}

function orderIsCrossingFree(order: string[], pairs: Array<[string, string]>): boolean {
    const pos = new Map(order.map((v, i) => [v, i]));
    const spans = pairs.map(([u, v]) => {
        const a = pos.get(u) as number;
        const b = pos.get(v) as number;
        return a < b ? [a, b] : [b, a];
    });
    for (let i = 0; i < spans.length; i += 1) {
        for (let j = i + 1; j < spans.length; j += 1) {
            const [a, b] = spans[i] as [number, number];
            const [c, d] = spans[j] as [number, number];
            if ((a < c && c < b && b < d) || (c < a && a < d && d < b)) return false;
        }
    }
    return true;
}

function isOuterplanar(graph: Record<string, string[]>): { result: boolean; order: string[] } {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const pairs = edgePairs(graph);
    const used = new Set<string>();
    const order: string[] = [];
    let witness: string[] = [];
    const walk = (): boolean => {
        if (order.length === labels.length) {
            if (orderIsCrossingFree(order, pairs)) {
                witness = [...order];
                return true;
            }
            return false;
        }
        for (const v of labels) {
            if (used.has(v)) continue;
            used.add(v);
            order.push(v);
            if (walk()) return true;
            order.pop();
            used.delete(v);
        }
        return false;
    };
    const result = walk();
    return { result, order: witness };
}

describe("Outerplanar Recognition", () => {
    it("agrees with brute force on the default graph", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]> };
        const frames = collect(input);
        const last = frames[frames.length - 1] as FrameLike;
        const oracle = isOuterplanar(input.graph);
        expect(last.meta.outerplanar).toBe(oracle.result);
        if (oracle.result) {
            expect(last.meta.order).toBe(oracle.order.join(""));
        }
    });

    it("agrees with brute force on small outerplanar and non-outerplanar graphs", () => {
        const cases: Array<Record<string, string[]>> = [
            { A: ["B", "C", "D"], B: ["A", "C"], C: ["A", "B", "D"], D: ["A", "C"] },
            { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
            { A: ["X", "Y", "Z"], B: ["X", "Y", "Z"], X: ["A", "B"], Y: ["A", "B"], Z: ["A", "B"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
        ];
        for (const graph of cases) {
            const frames = collect({ graph });
            const last = frames[frames.length - 1] as FrameLike;
            expect(last.meta.outerplanar).toBe(isOuterplanar(graph).result);
        }
    });

    it("emits well-formed frames and is deterministic", () => {
        const a = collect(mod.defaultInput);
        const b = collect(mod.defaultInput);
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        a.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });
});
