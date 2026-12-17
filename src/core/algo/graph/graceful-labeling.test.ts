import { describe, expect, it } from "vitest";
import mod from "./graceful-labeling";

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

function pairsOf(graph: Record<string, string[]>): Array<[string, string]> {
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

function bruteForce(graph: Record<string, string[]>): number[] | null {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const pairs = pairsOf(graph);
    const m = pairs.length;
    if (labels.length > m + 1) return null;
    const value = new Map<string, number>();
    const usedLabel = new Array<boolean>(m + 1).fill(false);
    const usedDiff = new Array<boolean>(m + 1).fill(false);
    const rec = (i: number): boolean => {
        if (i === labels.length) return true;
        const v = labels[i] as string;
        for (let candidate = 0; candidate <= m; candidate += 1) {
            if (usedLabel[candidate]) continue;
            const local = new Set<number>();
            const diffs: number[] = [];
            let ok = true;
            for (const [u, w] of pairs) {
                const other = u === v ? w : w === v ? u : "";
                if (!other || !value.has(other)) continue;
                const d = Math.abs(candidate - (value.get(other) as number));
                if (d === 0 || usedDiff[d] || local.has(d)) ok = false;
                local.add(d);
                diffs.push(d);
            }
            if (!ok) continue;
            value.set(v, candidate);
            usedLabel[candidate] = true;
            for (const d of diffs) usedDiff[d] = true;
            if (rec(i + 1)) return true;
            for (const d of diffs) usedDiff[d] = false;
            usedLabel[candidate] = false;
            value.delete(v);
        }
        return false;
    };
    if (!rec(0)) return null;
    return labels.map((v) => value.get(v) as number);
}

describe("Graceful Labeling", () => {
    it("agrees with brute force on the default graph", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]> };
        const frames = collect(input);
        const last = frames[frames.length - 1] as FrameLike;
        const oracle = bruteForce(input.graph);
        expect(last.meta.graceful).toBe(oracle !== null);
    });

    it("verifies the reported labeling when one is found", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]> };
        const frames = collect(input);
        const last = frames[frames.length - 1] as FrameLike;
        const labels = [
            ...new Set([...Object.keys(input.graph), ...Object.values(input.graph).flat()]),
        ].sort();
        const values = String(last.meta.labeling).split(",").map(Number);
        expect(values.length).toBe(labels.length);
        expect(new Set(values).size).toBe(values.length);
        const m = pairsOf(input.graph).length;
        for (const v of values) {
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(m);
        }
        const value = new Map(labels.map((v, i) => [v, values[i] as number]));
        const diffs = pairsOf(input.graph).map(([u, v]) =>
            Math.abs((value.get(u) as number) - (value.get(v) as number)),
        );
        expect(new Set(diffs).size).toBe(diffs.length);
        expect([...diffs].sort((a, b) => a - b)).toEqual(
            Array.from({ length: m }, (_, i) => i + 1),
        );
    });

    it("reports infeasibility when there are more vertices than labels", () => {
        const graph = { A: ["B"], B: ["A", "C"], C: ["B"], D: [], E: [] };
        const frames = collect({ graph });
        const last = frames[frames.length - 1] as FrameLike;
        expect(last.meta.graceful).toBe(false);
        expect(bruteForce(graph)).toBeNull();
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
