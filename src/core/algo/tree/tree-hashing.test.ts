import { describe, expect, it } from "vitest";
import mod from "./tree-hashing";
describe("TreeHashing", () => {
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

    it("matches an independently recomputed subtree hash", () => {
        const input = mod.defaultInput as {
            parentMap: Record<string, string | null>;
            ids: string[];
        };
        const kids = new Map<string, string[]>(input.ids.map((id) => [id, []]));
        for (const id of input.ids) {
            const parent = input.parentMap[id];
            if (parent) kids.get(parent)?.push(id);
        }
        const root = input.ids.find((id) => !(input.parentMap[id] ?? null)) ?? input.ids[0];
        const mix = (values: number[]): number => {
            let h = 7;
            for (const value of values) h = (h * 31 + value) % 1000003;
            return (h * 31 + 17) % 1000003;
        };
        const expected = new Map<string, number>();
        const visit = (node: string): number => {
            const childHashes = (kids.get(node) ?? []).map(visit).sort((a, b) => a - b);
            const hash = childHashes.length === 0 ? 11 : mix(childHashes);
            expected.set(node, hash);
            return hash;
        };
        if (root) visit(root);
        const last = [...mod.run(input)].at(-1)!;
        const reported = new Map(
            (last.meta["hashes"] as string[]).map((entry) => {
                const [key, value] = entry.split("=");
                return [key, Number(value)] as const;
            }),
        );
        expect(reported.get(root as string)).toBe(expected.get(root as string));
        for (const [id, hash] of expected) expect(reported.get(id)).toBe(hash);
    });
});
