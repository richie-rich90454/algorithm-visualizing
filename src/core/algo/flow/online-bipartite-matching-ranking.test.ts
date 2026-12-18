import { describe, expect, it } from "vitest";
import mod from "./online-bipartite-matching-ranking";

interface Input {
    left: string[];
    arrivals: string[];
    edges: [string, string][];
}

/** Independent oracle: enumerate every matching of arrivals to left vertices. */
function bruteOptimum(input: Input): number {
    const used = new Set<string>();
    const go = (index: number): number => {
        if (index === input.arrivals.length) return 0;
        const x = input.arrivals[index] as string;
        let best = go(index + 1);
        for (const [a, b] of input.edges) {
            if (a !== x || used.has(b)) continue;
            used.add(b);
            best = Math.max(best, 1 + go(index + 1));
            used.delete(b);
        }
        return best;
    };
    return go(0);
}

const lastMeta = (input: unknown): Record<string, unknown> => {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]?.meta ?? {};
};

describe("Online Bipartite Matching (Ranking)", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });
    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
    it("reports the offline optimum from an independent brute-force matching", () => {
        const inputs: Input[] = [
            mod.defaultInput as Input,
            {
                left: ["a", "b", "c"],
                arrivals: ["x", "y"],
                edges: [
                    ["x", "a"],
                    ["x", "b"],
                    ["y", "a"],
                ],
            },
            {
                left: ["a"],
                arrivals: ["x", "y", "z"],
                edges: [
                    ["x", "a"],
                    ["y", "a"],
                    ["z", "a"],
                ],
            },
        ];
        for (const input of inputs) {
            const meta = lastMeta(input);
            expect(meta.optimum).toBe(bruteOptimum(input));
            expect(meta.matching as number).toBeLessThanOrEqual(meta.optimum as number);
        }
    });
    it("produces a valid matching: every arrival and left vertex used once", () => {
        const meta = lastMeta(mod.defaultInput);
        const pairs = meta.pairs as string[];
        const arrivals = new Set<string>();
        const left = new Set<string>();
        for (const pair of pairs) {
            const [x, b] = pair.split("-") as [string, string];
            expect(arrivals.has(x)).toBe(false);
            expect(left.has(b)).toBe(false);
            arrivals.add(x);
            left.add(b);
        }
        expect(pairs.length).toBe(meta.matching);
    });
    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
