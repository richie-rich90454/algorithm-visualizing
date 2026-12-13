import { describe, expect, it } from "vitest";
import mod from "./lfr-benchmark";

function frames(input: unknown) {
    return [...mod.run(input)];
}

describe("LFR Benchmark", () => {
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

    it("preserves the drawn degree sequence when every stub is matched", () => {
        const last = frames({
            ...(mod.defaultInput as Record<string, unknown>),
            n: 10,
            seed: 4,
        } as Record<string, unknown>).at(-1)!;
        if ((last.meta.unmatched as number) === 0) {
            expect(last.meta.actualDegrees).toEqual(last.meta.targetDegrees);
        }
    });

    it("has a simple graph and a valid ground-truth partition", () => {
        const last = frames({
            ...(mod.defaultInput as Record<string, unknown>),
            n: 14,
            seed: 9,
        } as Record<string, unknown>).at(-1)!;
        const seen = new Set<string>();
        const incident = new Map<string, number>();
        for (const edge of last.edges) {
            expect(edge.sourceId).not.toBe(edge.targetId);
            const key = [edge.sourceId, edge.targetId].sort().join("|");
            expect(seen.has(key)).toBe(false);
            seen.add(key);
            incident.set(edge.sourceId, (incident.get(edge.sourceId) ?? 0) + 1);
            incident.set(edge.targetId, (incident.get(edge.targetId) ?? 0) + 1);
        }
        const communities = last.meta.communities as number[];
        expect(communities.length).toBe(14);
        expect(new Set(communities).size).toBeGreaterThan(0);
        const sizes = last.meta.communitySizes as number[];
        expect(sizes.reduce((sum, s) => sum + s, 0)).toBe(14);
    });

    it("tracks the mixing parameter within a small-graph tolerance", () => {
        const last = frames({
            ...(mod.defaultInput as Record<string, unknown>),
            n: 16,
            mu: 0.4,
            seed: 3,
        } as Record<string, unknown>).at(-1)!;
        const fraction = last.meta.externalFraction as number;
        expect(Math.abs(fraction - 0.4)).toBeLessThanOrEqual(0.25);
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
        expect(a.at(-1)?.edges).toEqual(b.at(-1)?.edges);
    });
});
