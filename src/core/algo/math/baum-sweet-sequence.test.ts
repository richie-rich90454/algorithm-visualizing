/**
 * baum-sweet-sequence.test.ts
 * The word is checked against an independent string-splitting oracle and a
 * known prefix. Frame shape, determinism, and termination are checked
 * separately.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./baum-sweet-sequence";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function term(n: number): number {
    if (n === 0) return 1;
    const gaps = n.toString(2).split("1");
    return gaps.some((gap) => gap.length % 2 === 1) ? 0 : 1;
}

function reference(limit: number): number[] {
    const out: number[] = [];
    for (let n = 0; n <= limit; n += 1) out.push(term(n));
    return out;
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

describe("Baum-Sweet Sequence", () => {
    for (const limit of [1, 8, 32, 64, 128]) {
        it(`matches the reference word up to ${limit}`, () => {
            const list = frames({ limit });
            expect(list[list.length - 1]?.meta["word"]).toEqual(reference(limit));
        });
    }

    it("starts with the known prefix", () => {
        const list = frames({ limit: 15 });
        const word = (list[list.length - 1]?.meta["word"] as number[]).join("");
        expect(word).toBe("1101100101001001");
    });

    it("counts the ones correctly", () => {
        const list = frames({ limit: 32 });
        const final = list[list.length - 1]?.meta;
        const word = final?.["word"] as number[];
        expect(final?.["ones"]).toBe(word.reduce((sum, value) => sum + value, 0));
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
        for (const odd of [null, undefined, {}, { limit: "x" }, { limit: -5 }, { limit: 1e9 }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
