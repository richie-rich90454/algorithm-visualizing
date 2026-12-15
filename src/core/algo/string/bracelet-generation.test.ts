/**
 * bracelet-generation.test.ts – Compares the generator with brute-force
 * equivalence classes under rotation and reflection.
 */

import { describe, expect, it } from "vitest";
import mod from "./bracelet-generation";

/** Independent oracle: enumerate every word and canonicalize its dihedral orbit. */
function bruteBracelets(n: number, alphabet: string): string[] {
    const k = alphabet.length;
    const canonical = (word: string): string => {
        let best = word;
        for (const base of [word, [...word].reverse().join("")]) {
            for (let i = 0; i < n; i += 1) {
                const rotated = base.slice(i) + base.slice(0, i);
                if (rotated < best) best = rotated;
            }
        }
        return best;
    };
    const seen = new Set<string>();
    for (let code = 0; code < k ** n; code += 1) {
        let value = code;
        let word = "";
        for (let i = 0; i < n; i += 1) {
            word += alphabet[value % k] ?? "?";
            value = Math.floor(value / k);
        }
        seen.add(canonical(word));
    }
    return [...seen].sort();
}

function collect(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

describe("Bracelet Generation", () => {
    it("lists exactly one word per dihedral class", () => {
        const cases: Array<[number, string]> = [
            [6, "ab"],
            [4, "abc"],
            [5, "ab"],
            [3, "abc"],
        ];
        for (const [n, alphabet] of cases) {
            const all = collect({ n, alphabet });
            const last = all[all.length - 1]!;
            expect([...(last.meta.bracelets as string[])].sort()).toEqual(bruteBracelets(n, alphabet));
        }
    });

    it("emits well-formed, in-range, deterministic frames", () => {
        const first = collect();
        const second = collect();
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));

        const lines = new Set<number>();
        first.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber!);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
        expect(first.length).toBeLessThan(700);
    });
});
