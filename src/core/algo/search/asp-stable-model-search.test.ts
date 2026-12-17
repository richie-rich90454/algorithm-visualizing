/**
 * asp-stable-model-search.test.ts – Oracle-based tests for Answer Set Search.
 */

import { describe, expect, it } from "vitest";
import stableModel from "./asp-stable-model-search";
import type { VisualFrame } from "@/types";

interface Rule {
    head: string;
    positive: string[];
    negative: string[];
}

/**
 * Independent oracle: a set M is stable when it is the least model of its
 * reduct. The least model is computed semantically as the intersection of all
 * models of the reduct, not by the module's closure loop.
 */
function oracle(rules: Rule[], atoms: string[]): string[] {
    const a = atoms.length;
    const results: string[] = [];
    const subsets = (): Set<string>[] => {
        const all: Set<string>[] = [];
        for (let mask = 0; mask < 2 ** a; mask += 1) {
            all.push(new Set(atoms.filter((_, index) => ((mask >> index) & 1) === 1)));
        }
        return all;
    };
    const allSubsets = subsets();
    for (const guess of allSubsets) {
        const reduct = rules
            .filter((rule) => rule.negative.every((atom) => !guess.has(atom)))
            .map((rule) => ({ head: rule.head, positive: rule.positive }));
        const models = allSubsets.filter((candidate) =>
            reduct.every((rule) =>
                rule.positive.every((atom) => candidate.has(atom))
                    ? candidate.has(rule.head)
                    : true,
            ),
        );
        const least = new Set(atoms.filter((atom) => models.every((model) => model.has(atom))));
        const equal = least.size === guess.size && [...least].every((atom) => guess.has(atom));
        if (equal) results.push(`{${[...guess].join(",")}}`);
    }
    return results.sort();
}

function collect(input: unknown): VisualFrame[] {
    return [...stableModel.run(input)];
}

function atomsOf(rules: Rule[]): string[] {
    const atoms = new Set<string>();
    for (const rule of rules) {
        atoms.add(rule.head);
        for (const atom of [...rule.positive, ...rule.negative]) atoms.add(atom);
    }
    return [...atoms].sort();
}

describe("AnswerSetSearch", () => {
    const defaultRules = (stableModel.defaultInput as { rules: Rule[] }).rules;

    it("agrees with the independent oracle on the default program", () => {
        const last = collect(stableModel.defaultInput).at(-1) as VisualFrame;
        expect([...(last.meta.stableModels as string[])].sort()).toEqual(
            oracle(defaultRules, atomsOf(defaultRules)),
        );
    });

    it("agrees with the oracle on other programs", () => {
        const programs: Rule[][] = [
            [{ head: "a", positive: [], negative: ["a"] }],
            [
                { head: "a", positive: ["b"], negative: [] },
                { head: "b", positive: ["a"], negative: [] },
            ],
            [
                { head: "p", positive: [], negative: ["q"] },
                { head: "q", positive: ["p"], negative: [] },
                { head: "r", positive: ["q"], negative: [] },
            ],
        ];
        for (const rules of programs) {
            const last = collect({ rules }).at(-1) as VisualFrame;
            expect([...(last.meta.stableModels as string[])].sort()).toEqual(
                oracle(rules, atomsOf(rules)),
            );
        }
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(stableModel.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("grid");
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(stableModel.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line in the default run", () => {
        const used = new Set(
            collect(stableModel.defaultInput).map((frame) => frame.codeLineNumber),
        );
        for (let line = 0; line < (stableModel.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(stableModel.defaultInput);
        const second = collect(stableModel.defaultInput);
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("handles malformed input without throwing", () => {
        expect(() => collect(null)).not.toThrow();
        expect(() => collect({ rules: "nope" })).not.toThrow();
    });
});
