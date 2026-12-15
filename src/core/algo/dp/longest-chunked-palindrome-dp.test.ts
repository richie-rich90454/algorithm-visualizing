/**
 * longest-chunked-palindrome-dp.test.ts - Recursive decomposition oracle,
 * frame shape, line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./longest-chunked-palindrome-dp";

/** Try every matching outer chunk length and keep the best count. */
function brute(s: string): number {
    if (s.length === 0) return 0;
    let best = 1;
    for (let c = 1; c * 2 <= s.length; c += 1) {
        if (s.slice(0, c) === s.slice(s.length - c)) {
            best = Math.max(best, 2 + brute(s.slice(c, s.length - c)));
        }
    }
    return best;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Longest Chunked Palindrome", () => {
    it("matches exhaustive decomposition on small strings", () => {
        const alphabet = ["a", "b", "c"];
        let seed = 7;
        const next = (limit: number): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed % limit;
        };
        for (let trial = 0; trial < 40; trial += 1) {
            const length = next(9);
            const text = Array.from({ length }, () => alphabet[next(alphabet.length)]).join("");
            const fs = frames({ text });
            expect(Number(fs[fs.length - 1]?.meta["answer"])).toBe(brute(text));
        }
    });

    it("agrees with known decompositions", () => {
        const cases: Array<[string, number]> = [
            ["volvo", 3],
            ["ghiabcdefhelloadamhelloabcdefghi", 7],
            ["merchant", 1],
            ["antaprezatepzapreanta", 11],
        ];
        for (const [text, expected] of cases) {
            expect(brute(text)).toBe(expected);
            const fs = frames({ text });
            expect(Number(fs[fs.length - 1]?.meta["answer"])).toBe(expected);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const fs = frames(mod.defaultInput);
        const pc = mod.pseudocode ?? [];
        expect(pc.length).toBeGreaterThanOrEqual(5);
        expect(pc.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        fs.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pc.length);
            used.add(frame.codeLineNumber as number);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((entity) => entity.type === "character")).toBe(true);
            expect(frame.meta).toBeDefined();
        });
        expect(used.size).toBe(pc.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(first.length).toBeGreaterThan(2);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
