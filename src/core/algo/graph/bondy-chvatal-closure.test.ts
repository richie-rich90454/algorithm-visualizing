import { describe, expect, it } from "vitest";
import mod from "./bondy-chvatal-closure";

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

function closure(graph: Record<string, string[]>): {
    degrees: Record<string, number>;
    complete: boolean;
} {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const n = labels.length;
    const adj = new Map<string, Set<string>>(labels.map((v) => [v, new Set<string>()]));
    for (const [u, list] of Object.entries(graph)) {
        for (const v of list) {
            if (u === v) continue;
            adj.get(u)?.add(v);
            adj.get(v)?.add(u);
        }
    }
    let changed = true;
    while (changed) {
        changed = false;
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                const u = labels[i] as string;
                const v = labels[j] as string;
                if (adj.get(u)?.has(v)) continue;
                if ((adj.get(u)?.size ?? 0) + (adj.get(v)?.size ?? 0) < n) continue;
                adj.get(u)?.add(v);
                adj.get(v)?.add(u);
                changed = true;
            }
        }
    }
    return {
        degrees: Object.fromEntries(labels.map((v) => [v, adj.get(v)?.size ?? 0])),
        complete: labels.every((u, i) => labels.slice(i + 1).every((v) => adj.get(u)?.has(v))),
    };
}

function hasHamiltonianCycle(graph: Record<string, string[]>): boolean {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const adj = new Map<string, Set<string>>(labels.map((v) => [v, new Set<string>()]));
    for (const [u, list] of Object.entries(graph)) {
        for (const v of list) {
            adj.get(u)?.add(v);
            adj.get(v)?.add(u);
        }
    }
    if (labels.length < 3) return false;
    const start = labels[0] as string;
    const rest = labels.slice(1);
    const used = new Set<string>([start]);
    const rec = (current: string, remaining: string[]): boolean => {
        if (remaining.length === 0) return adj.get(current)?.has(start) ?? false;
        for (const v of remaining) {
            if (!adj.get(current)?.has(v)) continue;
            used.add(v);
            if (
                rec(
                    v,
                    remaining.filter((x) => x !== v),
                )
            )
                return true;
            used.delete(v);
        }
        return false;
    };
    return rec(start, rest);
}

describe("Bondy-Chvatal Closure", () => {
    it("matches an independent closure computation", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]> };
        const frames = collect(input);
        const last = frames[frames.length - 1] as FrameLike;
        const oracle = closure(input.graph);
        expect(last.meta.closureComplete).toBe(oracle.complete);
        expect(last.meta.degrees).toEqual(oracle.degrees);
    });

    it("proves Hamiltonicity only when a Hamiltonian cycle exists", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]> };
        const frames = collect(input);
        const last = frames[frames.length - 1] as FrameLike;
        if (last.meta.closureComplete) {
            expect(hasHamiltonianCycle(input.graph)).toBe(true);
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
