/**
 * t9-predictive-text.test.ts – Independent keypad filter, frame shape,
 * coverage, determinism, and termination for T9 predictive text.
 */
import { describe, expect, it } from "vitest";
import mod from "./t9-predictive-text";
import type { VisualFrame } from "@/types";

const KEYS: Record<string, string> = {
    "2": "abc",
    "3": "def",
    "4": "ghi",
    "5": "jkl",
    "6": "mno",
    "7": "pqrs",
    "8": "tuv",
    "9": "wxyz",
};

/** Independent oracle: encode each word and keep the ones that match. */
function reference(digits: string, dictionary: string[]): string[] {
    const encode = (word: string): string =>
        word
            .split("")
            .map((letter) => Object.keys(KEYS).find((key) => KEYS[key]!.includes(letter)) ?? "")
            .join("");
    return dictionary.filter((word) => encode(word) === digits);
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(list: VisualFrame[]): Record<string, unknown> {
    return (list[list.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

const DICTIONARY = ["good", "home", "gone", "hood", "gold", "golf", "hold"];

describe("T9 Predictive Text", () => {
    for (const digits of ["4663", "43556", "2255", "9999"]) {
        it(`matches the independent filter for ${digits}`, () => {
            const meta = finalMeta(frames({ digits, dictionary: DICTIONARY }));
            expect(meta["matches"]).toEqual(reference(digits, DICTIONARY));
        });
    }

    it("keeps only prefixes that are spellable by the digits read", () => {
        const encode = (word: string): string =>
            word
                .split("")
                .map((letter) => Object.keys(KEYS).find((key) => KEYS[key]!.includes(letter)) ?? "")
                .join("");
        const list = frames({ digits: "466", dictionary: DICTIONARY });
        for (const frame of list) {
            const candidates = frame.meta["candidates"];
            if (!Array.isArray(candidates)) continue;
            for (const prefix of candidates as string[]) {
                if (prefix === "·") continue;
                const typed = "466".slice(0, prefix.length);
                const spellable = DICTIONARY.some(
                    (word) =>
                        word.startsWith(prefix) && encode(word.slice(0, prefix.length)) === typed,
                );
                expect(spellable).toBe(true);
            }
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
    });
});
