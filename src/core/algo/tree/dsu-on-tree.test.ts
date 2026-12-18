import { describe, expect, it } from "vitest";
import mod from "./dsu-on-tree";

interface Input {
    parentMap: Record<string, string | null>;
    ids: string[];
    colors: Record<string, number>;
}

describe("DsuOnTree", () => {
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
    it("terminates on a cyclic parent map", () => {
        const frames = [
            ...mod.run({
                parentMap: { A: "B", B: "A" },
                ids: ["A", "B"],
                colors: { A: 1, B: 2 },
            }),
        ];
        expect(frames.length).toBeGreaterThan(0);
    });
    it("matches an independent per-subtree distinct-color oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!;
        const children = new Map(input.ids.map((id) => [id, [] as string[]]));
        for (const id of input.ids) {
            const parent = input.parentMap[id] ?? null;
            if (parent !== null) children.get(parent)?.push(id);
        }
        const distinct = new Map<string, Set<number>>();
        const solve = (u: string): Set<number> => {
            const set = new Set<number>([input.colors[u]!]);
            for (const child of children.get(u) ?? []) {
                for (const color of solve(child)) set.add(color);
            }
            distinct.set(u, set);
            return set;
        };
        const roots = input.ids.filter((id) => (input.parentMap[id] ?? null) === null);
        for (const root of roots) solve(root);
        const reported = final.meta["distinct"] as string[];
        for (const [id, set] of distinct) {
            expect(reported).toContain(`${id}=${set.size}`);
        }
    });
});
