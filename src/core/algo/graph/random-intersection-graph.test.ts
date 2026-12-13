import { describe, expect, it } from "vitest";
import mod from "./random-intersection-graph";

function frames(input: unknown) {
    return [...mod.run(input)];
}

describe("Random Intersection Graph", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        }
        expect(all.at(-1)?.description).toContain("Done");
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(seen.has(i)).toBe(true);
    });

    it("matches an independent set-intersection oracle", () => {
        const choices = [
            [0, 1],
            [1, 2],
            [0, 2],
            [3, 4],
        ];
        const all = frames({ n: 4, elements: 5, picks: 2, choices });
        const last = all.at(-1)!;
        const expected = new Set<string>();
        for (let u = 0; u < choices.length; u += 1) {
            for (let v = u + 1; v < choices.length; v += 1) {
                if (choices[u]!.some((x) => choices[v]!.includes(x))) expected.add(`${u}-${v}`);
            }
        }
        const actual = new Set(
            last.edges.map((edge) => {
                const a = edge.sourceId.replace("node-", "").charCodeAt(0) - 65;
                const b = edge.targetId.replace("node-", "").charCodeAt(0) - 65;
                return `${Math.min(a, b)}-${Math.max(a, b)}`;
            }),
        );
        expect(actual).toEqual(expected);
    });

    it("is deterministic for the same seed", () => {
        const a = frames({ n: 8, seed: 5 });
        const b = frames({ n: 8, seed: 5 });
        expect(a.map((f) => f.description)).toEqual(b.map((f) => f.description));
        expect(a.at(-1)?.edges).toEqual(b.at(-1)?.edges);
    });

    it("keeps every chosen set at exactly k distinct elements", () => {
        const last = frames({ n: 6, elements: 5, picks: 3, seed: 2 }).at(-1)!;
        const sets = last.meta.sets as string[];
        for (const set of sets) {
            const values = set.split(",").filter(Boolean).map(Number);
            expect(values.length).toBe(3);
            expect(new Set(values).size).toBe(3);
        }
    });
});
