import { describe, expect, it } from "vitest";
import mod from "./b-coloring";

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

function bChromatic(graph: Record<string, string[]>): number {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const n = labels.length;
    const index = new Map(labels.map((v, i) => [v, i]));
    const adj: number[][] = labels.map(() => []);
    for (const [u, list] of Object.entries(graph)) {
        for (const v of list) {
            const a = index.get(u) as number;
            const b = index.get(v) as number;
            if (!adj[a]?.includes(b)) adj[a]?.push(b);
            if (!adj[b]?.includes(a)) adj[b]?.push(a);
        }
    }
    const color = new Array<number>(n).fill(0);
    let best = 0;
    const check = (): void => {
        const used = new Set(color);
        for (let i = 0; i < n; i += 1) {
            for (const j of adj[i] ?? []) if (color[i] === color[j]) return;
        }
        for (const c of used) {
            let hasB = false;
            for (let v = 0; v < n && !hasB; v += 1) {
                if (color[v] !== c) continue;
                const seen = new Set<number>();
                for (const w of adj[v] ?? []) if (color[w] !== c) seen.add(color[w] as number);
                if (seen.size === used.size - 1) hasB = true;
            }
            if (!hasB) return;
        }
        best = Math.max(best, used.size);
    };
    const rec = (i: number): void => {
        if (i === n) {
            check();
            return;
        }
        for (let c = 0; c < n; c += 1) {
            color[i] = c;
            rec(i + 1);
        }
    };
    rec(0);
    return best;
}

describe("b-Coloring", () => {
    it("matches the brute-force b-chromatic number", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]> };
        const frames = collect(input);
        const last = frames[frames.length - 1] as FrameLike;
        expect(last.meta.bChromatic).toBe(bChromatic(input.graph));
    });

    it("reports a proper witness coloring with a b-vertex per color", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]> };
        const frames = collect(input);
        const last = frames[frames.length - 1] as FrameLike;
        const labels = [
            ...new Set([...Object.keys(input.graph), ...Object.values(input.graph).flat()]),
        ].sort();
        const colors = String(last.meta.coloring).split(",").map(Number);
        const used = new Set(colors);
        expect(colors.length).toBe(labels.length);
        expect(colors.every((c) => c >= 0)).toBe(true);
        const index = new Map(labels.map((v, i) => [v, i]));
        const adj: number[][] = labels.map(() => []);
        for (const [u, list] of Object.entries(input.graph)) {
            for (const v of list) {
                const a = index.get(u) as number;
                const b = index.get(v) as number;
                if (!adj[a]?.includes(b)) adj[a]?.push(b);
                if (!adj[b]?.includes(a)) adj[b]?.push(a);
            }
        }
        for (let i = 0; i < labels.length; i += 1) {
            for (const j of adj[i] ?? []) expect(colors[i]).not.toBe(colors[j]);
        }
        for (const c of used) {
            let hasB = false;
            for (let v = 0; v < labels.length && !hasB; v += 1) {
                if (colors[v] !== c) continue;
                const seen = new Set<number>();
                for (const w of adj[v] ?? []) if (colors[w] !== c) seen.add(colors[w] as number);
                if (seen.size === used.size - 1) hasB = true;
            }
            expect(hasB).toBe(true);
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
