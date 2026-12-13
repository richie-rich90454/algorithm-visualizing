import { describe, expect, it } from "vitest";
import mod from "./metropolis-hastings-random-walk";

function frames(input: unknown) {
    return [...mod.run(input)];
}

describe("Metropolis-Hastings Random Walk", () => {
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

    it("uses the exact Metropolis acceptance probability", () => {
        const graph = {
            A: ["B", "C"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["B", "C", "E"],
            E: ["D"],
        };
        const degree: Record<string, number> = {};
        for (const [u, list] of Object.entries(graph)) degree[u] = list.length;
        const all = frames({ graph, steps: 5, seed: 8, start: "A" });
        const proposal = all.find((f) => f.codeLineNumber === 1)!;
        const expected = Math.min(1, degree.A! / degree[proposal.meta.proposed as string]!);
        expect(proposal.meta.acceptProbability).toBeCloseTo(expected, 10);
    });

    it("converges to a uniform visit histogram on a cycle", () => {
        const graph = { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] };
        const steps = 1000;
        const last = frames({ graph, steps, seed: 12, start: "A" }).at(-1)!;
        const visits = last.meta.visits as number[];
        expect(visits.reduce((sum, v) => sum + v, 0)).toBe(steps + 1);
        const expected = (steps + 1) / 5;
        for (const count of visits) expect(Math.abs(count - expected)).toBeLessThan(70);
    });

    it("is deterministic for the same seed", () => {
        const a = frames({ ...(mod.defaultInput as Record<string, unknown>), seed: 21 } as Record<
            string,
            unknown
        >);
        const b = frames({ ...(mod.defaultInput as Record<string, unknown>), seed: 21 } as Record<
            string,
            unknown
        >);
        expect(a.map((f) => f.description)).toEqual(b.map((f) => f.description));
        expect(a.at(-1)?.meta).toEqual(b.at(-1)?.meta);
    });
});
