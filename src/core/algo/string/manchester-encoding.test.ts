/** Manchester symbols against an independent bit table, plus frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./manchester-encoding";
import type { VisualFrame } from "@/types";

const TABLE: Record<string, string> = { "0": "HL", "1": "LH" };

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function symbols(input: unknown = mod.defaultInput): string {
    return String((frames(input).at(-1) as VisualFrame).meta["symbols"] ?? "");
}

function expected(bits: string): string {
    return [...bits].map((bit) => TABLE[bit] ?? "").join("");
}

describe("Manchester Encoding", () => {
    it("matches the IEEE table on the default bits", () => {
        expect(symbols()).toBe(expected("10110010"));
    });

    it("round-trips arbitrary bit strings", () => {
        for (const bits of ["0", "1", "0000", "1111", "010101", "110011001100"]) {
            expect(symbols({ bits })).toBe(expected(bits));
        }
    });

    it("keeps a mid-bit transition in every pair", () => {
        const stream = symbols({ bits: "00101101" });
        for (let index = 0; index < stream.length; index += 2) {
            expect(stream[index]).not.toBe(stream[index + 1]);
        }
    });

    it("drops characters that are not bits", () => {
        expect(symbols({ bits: "1x0 1!" })).toBe(expected("101"));
        expect(symbols({ bits: "" })).toBe("");
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
            const ids = new Set<string>();
            frame.entities.forEach((entity) => {
                expect(ids.has(entity.id)).toBe(false);
                ids.add(entity.id);
            });
            lines.add(frame.codeLineNumber as number);
        });
        (mod.pseudocode ?? []).forEach((_, index) => expect(lines.has(index)).toBe(true));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
