/** Known group orders, table consistency, frame shape, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./todd-coxeter-coset-enumeration";
import type { VisualFrame } from "@/types";

interface Presentation {
    generators: string[];
    relators: string[];
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function lastMeta(input: unknown): Record<string, unknown> {
    const list = frames(input);
    return (list[list.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function checkShape(list: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(list.length).toBeGreaterThan(0);
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

describe("Todd-Coxeter coset enumeration", () => {
    const cases: Array<{ presentation: Presentation; expected: number }> = [
        { presentation: { generators: ["a"], relators: ["aaaaa"] }, expected: 5 },
        { presentation: { generators: ["a", "b"], relators: ["aaa", "bb", "abab"] }, expected: 6 },
        { presentation: { generators: ["a"], relators: ["a"] }, expected: 1 },
        { presentation: { generators: ["a", "b"], relators: ["aaaa", "bb", "abab"] }, expected: 8 },
    ];

    it("computes the index of known presentations", () => {
        for (const { presentation, expected } of cases) {
            const meta = lastMeta(presentation);
            expect(meta["valid"]).toBe(true);
            expect(meta["index"]).toBe(expected);
        }
    });

    it("produces a complete, inverse-consistent coset table", () => {
        for (const { presentation } of cases) {
            const meta = lastMeta(presentation);
            const table = meta["table"] as number[][];
            const cosets = meta["cosets"] as number[];
            const columns = table[0]?.length ?? 0;
            table.forEach((row, rowIndex) => {
                row.forEach((target, column) => {
                    expect(target).toBeGreaterThanOrEqual(0);
                    const targetRow = cosets.indexOf(target);
                    expect(targetRow).toBeGreaterThanOrEqual(0);
                    expect(table[targetRow]?.[column ^ 1]).toBe(cosets[rowIndex]);
                });
            });
        }
    });

    it("rejects malformed presentations without throwing", () => {
        for (const bad of [
            { generators: ["a"], relators: ["ab"] },
            { generators: [], relators: ["a"] },
            { generators: ["a"], relators: [] },
            { generators: ["a"], relators: [""] },
        ]) {
            const list = frames(bad);
            expect(list.length).toBeGreaterThan(0);
            expect(list[list.length - 1]?.meta["valid"]).toBe(false);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames(mod.defaultInput).map((frame) => frame.codeLineNumber));
        const missing: number[] = [];
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            if (!used.has(line)) missing.push(line);
        }
        expect(missing).toEqual([]);
    });

    it("has well-shaped frames and terminates", () => {
        const list = frames(mod.defaultInput);
        checkShape(list);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(list.length);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
