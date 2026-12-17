/**
 * version-space-learning.test.ts – Oracle-based tests for Version Space Learning.
 */

import { describe, expect, it } from "vitest";
import versionSpace from "./version-space-learning";
import type { VisualFrame } from "@/types";

interface Example {
    values: string[];
    positive: boolean;
}

/** Independent oracle: enumerate hypotheses and filter by every example. */
function oracle(domains: string[][], examples: Example[]): string[] {
    let hypotheses: string[][] = [[]];
    for (const domain of domains) {
        const next: string[][] = [];
        for (const prefix of hypotheses) {
            for (const value of ["?", ...domain]) next.push([...prefix, value]);
        }
        hypotheses = next;
    }
    const covers = (h: string[], values: string[]): boolean =>
        h.every((test, index) => test === "?" || test === values[index]);
    const survivors = hypotheses.filter((h) =>
        examples.every((example) =>
            example.positive ? covers(h, example.values) : !covers(h, example.values),
        ),
    );
    return survivors.map((h) => h.join("/"));
}

function collect(input: unknown): VisualFrame[] {
    return [...versionSpace.run(input)];
}

describe("VersionSpaceLearning", () => {
    const defaultInput = versionSpace.defaultInput as { domains: string[][]; examples: Example[] };

    it("agrees with the independent oracle on the default input", () => {
        const last = collect(versionSpace.defaultInput).at(-1) as VisualFrame;
        expect(last.meta.versionSpace).toEqual(oracle(defaultInput.domains, defaultInput.examples));
    });

    it("agrees with the oracle on other example sequences", () => {
        const cases: Example[][] = [
            [{ values: ["sunny", "warm"], positive: true }],
            [
                { values: ["sunny", "warm"], positive: true },
                { values: ["sunny", "warm"], positive: false },
            ],
            [
                { values: ["rainy", "cold"], positive: true },
                { values: ["sunny", "warm"], positive: true },
            ],
            [
                { values: ["sunny", "warm"], positive: true },
                { values: ["rainy", "cold"], positive: false },
                { values: ["sunny", "cold"], positive: false },
            ],
        ];
        for (const examples of cases) {
            const last = collect({ domains: defaultInput.domains, examples }).at(-1) as VisualFrame;
            expect(last.meta.versionSpace).toEqual(oracle(defaultInput.domains, examples));
        }
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(versionSpace.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("grid");
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(versionSpace.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line in the default run", () => {
        const used = new Set(
            collect(versionSpace.defaultInput).map((frame) => frame.codeLineNumber),
        );
        for (let line = 0; line < (versionSpace.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(versionSpace.defaultInput);
        const second = collect(versionSpace.defaultInput);
        expect(first.length).toBeLessThan(100);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("reports an empty version space for contradictory examples", () => {
        const examples: Example[] = [
            { values: ["sunny", "warm"], positive: true },
            { values: ["sunny", "warm"], positive: false },
        ];
        const last = collect({ domains: defaultInput.domains, examples }).at(-1) as VisualFrame;
        expect(last.meta.versionSpace).toEqual([]);
    });

    it("handles malformed input without throwing", () => {
        expect(() => collect(null)).not.toThrow();
        expect(() => collect({ domains: "nope", examples: 3 })).not.toThrow();
    });
});
