import { describe, expect, it } from "vitest";
import mod from "./two-factor";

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

function bruteForceTwoFactor(graph: Record<string, string[]>): number[] | null {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const index = new Map(labels.map((v, i) => [v, i]));
    const pairs = pairsOf(graph);
    for (let mask = 0; mask < 1 << pairs.length; mask += 1) {
        const degree = new Array<number>(labels.length).fill(0);
        const chosen: number[] = [];
        for (let i = 0; i < pairs.length; i += 1) {
            if (!(mask & (1 << i))) continue;
            const [u, v] = pairs[i] as [string, string];
            degree[index.get(u) as number] = (degree[index.get(u) as number] as number) + 1;
            degree[index.get(v) as number] = (degree[index.get(v) as number] as number) + 1;
            chosen.push(i);
        }
        if (degree.every((d) => d === 2)) return chosen;
    }
    return null;
}

describe("Two-Factor Search", () => {
    it("matches brute force on the default graph", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]> };
        const frames = collect(input);
        const last = frames[frames.length - 1] as FrameLike;
        const oracle = bruteForceTwoFactor(input.graph);
        expect(last.meta.found).toBe(oracle !== null);
    });

    it("verifies the reported edges really form a 2-factor", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]> };
        const frames = collect(input);
        const last = frames[frames.length - 1] as FrameLike;
        const pairs = pairsOf(input.graph);
        const labels = [
            ...new Set([...Object.keys(input.graph), ...Object.values(input.graph).flat()]),
        ].sort();
        const degree = new Map<string, number>(labels.map((v) => [v, 0]));
        const chosen = String(last.meta.chosen)
            .split(",")
            .filter((x) => x.length > 0)
            .map(Number);
        for (const i of chosen) {
            const [u, v] = pairs[i] as [string, string];
            degree.set(u, (degree.get(u) ?? 0) + 1);
            degree.set(v, (degree.get(v) ?? 0) + 1);
        }
        for (const v of labels) expect(degree.get(v)).toBe(2);
    });

    it("detects a graph with no 2-factor", () => {
        const graph = { A: ["B"], B: ["A", "C"], C: ["B"] };
        const frames = collect({ graph });
        const last = frames[frames.length - 1] as FrameLike;
        expect(last.meta.found).toBe(false);
        expect(bruteForceTwoFactor(graph)).toBeNull();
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
