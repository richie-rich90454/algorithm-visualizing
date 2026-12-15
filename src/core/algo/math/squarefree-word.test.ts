/**
 * squarefree-word.test.ts
 * The final word is checked against an independent morphism-and-prefix
 * computation, and is verified to contain no square. Frame shape, determinism,
 * and termination are checked separately.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./squarefree-word";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

const MAP: Record<string, string> = { "0": "012", "1": "02", "2": "1" };

function hasSquare(word: string): boolean {
    for (let start = 0; start < word.length; start += 1) {
        for (let length = 1; start + 2 * length <= word.length; length += 1) {
            if (word.slice(start, start + length) === word.slice(start + length, start + 2 * length)) return true;
        }
    }
    return false;
}

function reference(iterations: number, maxLength: number): string {
    let word = "0";
    for (let i = 0; i < iterations; i += 1) {
        const mapped = [...word].map((symbol) => MAP[symbol] ?? symbol).join("").slice(0, maxLength);
        let keep = mapped.length;
        while (keep > 0 && hasSquare(mapped.slice(0, keep))) keep -= 1;
        word = mapped.slice(0, keep);
    }
    return word;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.edges.length).toBe(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("Squarefree Word", () => {
    for (const config of [
        { iterations: 1, maxLength: 120 },
        { iterations: 2, maxLength: 120 },
        { iterations: 4, maxLength: 120 },
        { iterations: 6, maxLength: 40 },
    ]) {
        it(`matches the reference for ${config.iterations} iterations and cap ${config.maxLength}`, () => {
            const list = frames(config);
            expect(list[list.length - 1]?.meta["word"]).toBe(reference(config.iterations, config.maxLength));
        });
    }

    it("produces a squarefree word over three letters", () => {
        const list = frames(mod.defaultInput);
        const word = list[list.length - 1]?.meta["word"] as string;
        expect(word.length).toBeGreaterThan(10);
        expect(hasSquare(word)).toBe(false);
        expect([...word].every((symbol) => "012".includes(symbol))).toBe(true);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates, is deterministic, and tolerates odd inputs", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
        for (const odd of [null, undefined, {}, { iterations: "x" }, { iterations: -5 }, { maxLength: 1e9 }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
