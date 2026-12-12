import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./witness-complex";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function edgeKeys(frames: VisualFrame[]): string[] {
    const final = frames.at(-1);
    return (final?.edges ?? []).map((edge) => edge.id).sort();
}

describe("WitnessComplex", () => {
    it("yields well-formed frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        for (const frame of frames) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        }
    });

    it("references every pseudocode line", () => {
        const seen = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("emits unique edges with valid endpoints", () => {
        const final = collect(mod.defaultInput).at(-1);
        const edges = final?.edges ?? [];
        expect(edges.length).toBeGreaterThan(0);
        const ids = new Set(edges.map((edge) => edge.id));
        expect(ids.size).toBe(edges.length);
        for (const edge of edges) {
            expect(edge.sourceId).not.toBe(edge.targetId);
        }
    });

    it("only gains edges when the witness grid is refined", () => {
        const coarse = new Set(edgeKeys(collect({ ...(mod.defaultInput as object), grid: 7 })));
        const dense = new Set(edgeKeys(collect({ ...(mod.defaultInput as object), grid: 13 })));
        for (const key of coarse) {
            expect(dense.has(key)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(5000);
    });
});
