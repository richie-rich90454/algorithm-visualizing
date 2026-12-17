import { describe, expect, it } from "vitest";
import mod from "./mos-on-trees";

/** Independent BFS over the parent map to count distinct values on each path. */
function oracle(
    parentMap: Record<string, string | null>,
    values: Record<string, number>,
    queries: [string, string][],
): number[] {
    const adjacency = new Map<string, string[]>();
    for (const [child, parent] of Object.entries(parentMap)) {
        if (!parent) continue;
        adjacency.set(child, [...(adjacency.get(child) ?? []), parent]);
        adjacency.set(parent, [...(adjacency.get(parent) ?? []), child]);
    }
    const path = (a: string, b: string): string[] => {
        const previous = new Map<string, string | null>([[a, null]]);
        const queue = [a];
        for (let i = 0; i < queue.length && !previous.has(b); i += 1) {
            const u = queue[i] as string;
            for (const v of adjacency.get(u) ?? []) {
                if (!previous.has(v)) {
                    previous.set(v, u);
                    queue.push(v);
                }
            }
        }
        const out: string[] = [];
        let current: string | null = b;
        while (current !== null) {
            out.unshift(current);
            current = previous.get(current) ?? null;
        }
        return out;
    };
    return queries.map(([a, b]) => new Set(path(a, b).map((x) => values[x] ?? 0)).size);
}

describe("MosOnTrees", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray(f.value?.entities)).toBe(true);
    });
    it("finishes and the generator terminates cleanly", () => {
        const g = mod.run(mod.defaultInput);
        let n = 0;
        for (const fr of g) {
            expect(fr.entities.length).toBeGreaterThan(0);
            n += 1;
        }
        expect(n).toBeGreaterThan(0);
    });
    it("matches a BFS path oracle and survives a cyclic parent map", () => {
        const input = mod.defaultInput as {
            parentMap: Record<string, string | null>;
            values: Record<string, number>;
            queries: [string, string][];
        };
        const last = [...mod.run(input)].at(-1);
        expect(last?.meta["answers"]).toEqual(oracle(input.parentMap, input.values, input.queries));
        const cyclic = [
            ...mod.run({
                parentMap: { A: "B", B: "A" },
                ids: ["A", "B"],
                values: { A: 1, B: 2 },
                queries: [["A", "B"]],
            }),
        ];
        expect(cyclic.length).toBeGreaterThan(0);
    });
});
