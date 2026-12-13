import { describe, expect, it } from "vitest";
import mod from "./random-dot-product-graph";

function frames(input: unknown) {
    return [...mod.run(input)];
}

describe("Random Dot Product Graph", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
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

    it("matches an independent inner-product oracle on fixed latents", () => {
        const latents = [
            [1, 0],
            [1, 0],
            [0, 1],
            [0.5, 0.5],
        ];
        const threshold = 0.3;
        const all = frames({ n: 4, dimension: 2, threshold, latents });
        const last = all.at(-1)!;
        const expected = new Set<string>();
        for (let u = 0; u < latents.length; u += 1) {
            for (let v = u + 1; v < latents.length; v += 1) {
                const p =
                    (latents[u]![0]! * latents[v]![0]! + latents[u]![1]! * latents[v]![1]!) / 2;
                if (p >= threshold) expected.add(`${u}-${v}`);
            }
        }
        const actual = new Set(
            last.edges.map((edge) => {
                const a = Number(edge.sourceId.replace("node-", "").charCodeAt(0) - 65);
                const b = Number(edge.targetId.replace("node-", "").charCodeAt(0) - 65);
                return `${Math.min(a, b)}-${Math.max(a, b)}`;
            }),
        );
        expect(actual).toEqual(expected);
        expect(last.meta.edgeCount).toBe(expected.size);
    });

    it("is deterministic for the same seed", () => {
        const a = frames({ n: 7, seed: 42 });
        const b = frames({ n: 7, seed: 42 });
        expect(a.map((f) => f.description)).toEqual(b.map((f) => f.description));
        expect(a.at(-1)?.edges).toEqual(b.at(-1)?.edges);
    });

    it("produces a simple undirected graph", () => {
        const last = frames({ n: 8, seed: 3 }).at(-1)!;
        const seen = new Set<string>();
        for (const edge of last.edges) {
            expect(edge.sourceId).not.toBe(edge.targetId);
            const key = [edge.sourceId, edge.targetId].sort().join("|");
            expect(seen.has(key)).toBe(false);
            seen.add(key);
            expect(edge.directed).toBe(false);
        }
    });
});
