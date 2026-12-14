/** Brute-force permutation oracle, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./cryptarithm-solver";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function lettersOf(addends: string[], result: string): string[] {
    const seen = new Set<string>();
    for (const word of [...addends, result]) for (const ch of word) seen.add(ch);
    return [...seen];
}

function valueOf(word: string, assign: Record<string, number>): number {
    let value = 0;
    for (const ch of word) value = value * 10 + (assign[ch] as number);
    return value;
}

/** Enumerate every digit permutation and keep the valid equations. */
function brute(addends: string[], result: string): Set<string> {
    const letters = lettersOf(addends, result);
    const leading = new Set([...addends, result].map((word) => word[0] as string));
    const solutions = new Set<string>();
    const used = Array.from({ length: 10 }, () => false);
    const assign: Record<string, number> = {};
    const place = (index: number): void => {
        if (index === letters.length) {
            const target = valueOf(result, assign);
            const total = addends.reduce((sum, word) => sum + valueOf(word, assign), 0);
            if (total === target) solutions.add(letters.map((letter) => `${letter}=${assign[letter]}`).join(","));
            return;
        }
        const letter = letters[index] as string;
        for (let digit = 0; digit <= 9; digit += 1) {
            if (used[digit]) continue;
            if (digit === 0 && leading.has(letter)) continue;
            used[digit] = true;
            assign[letter] = digit;
            place(index + 1);
            delete assign[letter];
            used[digit] = false;
        }
    };
    place(0);
    return solutions;
}

function solutionKey(frame: VisualFrame, addends: string[], result: string): string {
    const solution = frame.meta["solution"] as Record<string, number>;
    const letters = lettersOf(addends, result);
    return letters.map((letter) => `${letter}=${solution[letter]}`).join(",");
}

describe("Cryptarithm Solver", () => {
    it("produces well-formed frames", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("solves SEND + MORE = MONEY", () => {
        const final = frames({ addends: ["SEND", "MORE"], result: "MONEY" }).at(-1) as VisualFrame;
        expect(final.meta["solved"]).toBe(true);
        const assign = final.meta["solution"] as Record<string, number>;
        expect(9567 + 1085).toBe(10652);
        expect([assign["S"], assign["E"], assign["N"], assign["D"]].join("")).toBe("9567");
        expect([assign["M"], assign["O"], assign["R"], assign["E"]].join("")).toBe("1085");
        expect([assign["M"], assign["O"], assign["N"], assign["E"], assign["Y"]].join("")).toBe("10652");
    });

    it("agrees with the brute-force oracle on small cryptarithms", () => {
        const cases: { addends: string[]; result: string }[] = [
            { addends: ["I", "BB"], result: "ILL" },
            { addends: ["TWO", "TWO"], result: "FOUR" },
            { addends: ["AA"], result: "AB" },
            { addends: ["AB", "CA"], result: "DD" },
        ];
        for (const task of cases) {
            const expected = brute(task.addends, task.result);
            const final = frames(task).at(-1) as VisualFrame;
            if (expected.size === 0) {
                expect(final.meta["solved"]).toBe(false);
            } else {
                expect(final.meta["solved"]).toBe(true);
                expect(expected.has(solutionKey(final, task.addends, task.result))).toBe(true);
            }
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
