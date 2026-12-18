import { describe, expect, it } from "vitest";
import mod from "./metric-dimension-exact";

interface Frame {
    meta: Record<string, unknown>;
    entities: unknown[];
    edges: unknown[];
    layout: string;
}

function frames(input: unknown): Frame[] {
    return [...mod.run(input)] as Frame[];
}

function finalMeta(input: unknown, key: string): unknown {
    const all = frames(input);
    return all[all.length - 1].meta[key];
}

function distancesOf(graph: Record<string, string[]>): {
    labels: string[];
    dist: Map<string, Map<string, number>>;
} {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const adjacency = new Map(labels.map((v) => [v, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const v of neighbors) {
            adjacency.get(u)?.add(v);
            adjacency.get(v)?.add(u);
        }
    }
    const dist = new Map<string, Map<string, number>>();
    for (const s of labels) {
        const d = new Map<string, number>([[s, 0]]);
        const queue = [s];
        for (let i = 0; i < queue.length; i++) {
            const v = queue[i];
            for (const u of adjacency.get(v) ?? []) {
                if (!d.has(u)) {
                    d.set(u, (d.get(v) as number) + 1);
                    queue.push(u);
                }
            }
        }
        dist.set(s, d);
    }
    return { labels, dist };
}

function resolves(
    set: string[],
    labels: string[],
    dist: Map<string, Map<string, number>>,
): boolean {
    for (let i = 0; i < labels.length; i++) {
        for (let j = i + 1; j < labels.length; j++) {
            if (!set.some((s) => dist.get(s)?.get(labels[i]) !== dist.get(s)?.get(labels[j])))
                return false;
        }
    }
    return true;
}

function* combos(
    items: string[],
    k: number,
    start = 0,
    prefix: string[] = [],
): Generator<string[]> {
    if (prefix.length === k) {
        yield [...prefix];
        return;
    }
    for (let i = start; i < items.length; i++) {
        prefix.push(items[i]);
        yield* combos(items, k, i + 1, prefix);
        prefix.pop();
    }
}

function bruteForceDimension(graph: Record<string, string[]>): number {
    const { labels, dist } = distancesOf(graph);
    for (let k = 0; k <= labels.length; k++) {
        for (const candidate of combos(labels, k)) if (resolves(candidate, labels, dist)) return k;
    }
    return labels.length;
}

describe("Metric Dimension", () => {
    it("emits graph frames and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
        }
    });

    it("matches known dimensions", () => {
        const path = { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D"] };
        expect(finalMeta({ graph: path }, "dimension")).toBe(1);
        const star = { H: ["A", "B", "C", "D"], A: ["H"], B: ["H"], C: ["H"], D: ["H"] };
        expect(finalMeta({ graph: star }, "dimension")).toBe(3);
        const k4 = {
            A: ["B", "C", "D"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["A", "B", "C"],
        };
        expect(finalMeta({ graph: k4 }, "dimension")).toBe(3);
        expect(finalMeta(mod.defaultInput, "dimension")).toBe(2);
    });

    it("agrees with brute force and is minimal", () => {
        const cases: Array<Record<string, string[]>> = [
            (mod.defaultInput as { graph: Record<string, string[]> }).graph,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B", "D"], D: ["C"] },
        ];
        for (const graph of cases) {
            const all = frames({ graph });
            const dimension = all[all.length - 1].meta.dimension as number;
            expect(dimension).toBe(bruteForceDimension(graph));
            const { labels, dist } = distancesOf(graph);
            const set = String(all[all.length - 1].meta.resolvingSet).split(",");
            expect(resolves(set, labels, dist)).toBe(true);
            if (dimension > 0) {
                for (const smaller of combos(labels, dimension - 1)) {
                    expect(resolves(smaller, labels, dist)).toBe(false);
                }
            }
        }
    });

    it("is deterministic", () => {
        expect(finalMeta(mod.defaultInput, "resolvingSet")).toBe(
            finalMeta(mod.defaultInput, "resolvingSet"),
        );
        expect(finalMeta(mod.defaultInput, "dimension")).toBe(
            finalMeta(mod.defaultInput, "dimension"),
        );
    });
});
