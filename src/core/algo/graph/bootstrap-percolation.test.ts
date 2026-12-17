import { describe, expect, it } from "vitest";
import mod from "./bootstrap-percolation";

interface Frame {
    meta: Record<string, unknown>;
    entities: Array<{ state: string }>;
    edges: unknown[];
    layout: string;
    codeLineNumber?: number;
}

function frames(input: unknown): Frame[] {
    return [...mod.run(input)] as Frame[];
}

function finalMeta(input: unknown, key: string): unknown {
    const all = frames(input);
    return all[all.length - 1].meta[key];
}

function symmetric(graph: Record<string, string[]>): Record<string, string[]> {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const sets = new Map(labels.map((l) => [l, new Set<string>()]));
    for (const [u, ns] of Object.entries(graph)) {
        for (const v of ns) {
            if (u === v || !sets.has(v)) continue;
            sets.get(u)?.add(v);
            sets.get(v)?.add(u);
        }
    }
    const out: Record<string, string[]> = {};
    for (const l of labels) out[l] = [...(sets.get(l) as Set<string>)].sort();
    return out;
}

/** Independent oracle: repeat the threshold rule until a full pass changes nothing. */
function closure(graph: Record<string, string[]>, threshold: number, seeds: string[]): string[] {
    const adj = symmetric(graph);
    const active = new Set(seeds.filter((s) => s in adj));
    for (;;) {
        const fresh: string[] = [];
        for (const v of Object.keys(adj)) {
            if (active.has(v)) continue;
            const count = adj[v].filter((u) => active.has(u)).length;
            if (count >= threshold) fresh.push(v);
        }
        if (fresh.length === 0) return [...active].sort();
        for (const v of fresh) active.add(v);
    }
}

function component(graph: Record<string, string[]>, start: string): Set<string> {
    const adj = symmetric(graph);
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length > 0) {
        const u = queue.shift() as string;
        for (const v of adj[u] ?? []) {
            if (!seen.has(v)) {
                seen.add(v);
                queue.push(v);
            }
        }
    }
    return seen;
}

describe("Bootstrap Percolation", () => {
    it("emits graph frames with in-range code lines and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan((mod.pseudocode ?? []).length);
        }
    });

    it("matches an independent closure oracle on several thresholds", () => {
        const input = mod.defaultInput as {
            graph: Record<string, string[]>;
            threshold: number;
            seeds: string[];
        };
        for (const threshold of [1, 2, 3, 5]) {
            const expected = closure(input.graph, threshold, input.seeds);
            const actual = String(finalMeta({ ...input, threshold }, "activeList"))
                .split(",")
                .filter(Boolean);
            expect(actual).toEqual(expected);
        }
    });

    it("activates the whole 3x3 grid from a plus-shaped seed set at threshold 2", () => {
        expect(finalMeta(mod.defaultInput, "activeCount")).toBe(9);
    });

    it("with threshold 1 activates exactly the seed components", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]>; seeds: string[] };
        const expected = new Set<string>();
        for (const seed of input.seeds)
            for (const v of component(input.graph, seed)) expected.add(v);
        const actual = String(finalMeta({ ...input, threshold: 1 }, "activeList"))
            .split(",")
            .filter(Boolean);
        expect(new Set(actual)).toEqual(expected);
    });

    it("with a huge threshold keeps only the seeds", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]>; seeds: string[] };
        const actual = String(finalMeta({ ...input, threshold: 50 }, "activeList"))
            .split(",")
            .filter(Boolean);
        expect(actual).toEqual([...input.seeds].sort());
    });

    it("never drops a vertex from the active set", () => {
        let previous = new Set<string>();
        for (const frame of frames(mod.defaultInput)) {
            const current = new Set(String(frame.meta.activeList).split(",").filter(Boolean));
            for (const v of previous) expect(current.has(v)).toBe(true);
            previous = current;
        }
    });

    it("is deterministic", () => {
        expect(finalMeta(mod.defaultInput, "activeList")).toEqual(
            finalMeta(mod.defaultInput, "activeList"),
        );
        expect(finalMeta(mod.defaultInput, "round")).toBe(finalMeta(mod.defaultInput, "round"));
    });
});
