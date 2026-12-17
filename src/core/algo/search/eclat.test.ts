/**
 * eclat.test.ts – Companion test for Eclat.
 *
 * Verifies frame shape and pseudocode coverage, compares the emitted
 * itemsets against a brute-force subset enumeration, and checks
 * termination and determinism.
 */

import { describe, expect, it } from "vitest";
import module from "./eclat";
import type { VisualFrame } from "@/types";

interface EclatInput {
    transactions: number[][];
    minSupport: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...module.run(input)];
}

/** Independent oracle: enumerate every subset and count its support. */
function bruteForce({ transactions, minSupport }: EclatInput): string[] {
    const items = [...new Set(transactions.flat())].sort((a, b) => a - b);
    const results: string[] = [];
    for (let mask = 1; mask < 1 << items.length; mask += 1) {
        const subset = items.filter((_, index) => (mask & (1 << index)) !== 0);
        const support = transactions.filter((row) =>
            subset.every((item) => row.includes(item)),
        ).length;
        if (support >= minSupport) {
            results.push(subset.join(","));
        }
    }
    return results.sort();
}

describe("Eclat", () => {
    it("emits well-shaped frames covering every pseudocode line", () => {
        const frames = collect(module.defaultInput);
        const lines = module.pseudocode?.length ?? 0;
        const seen = new Set<number>();

        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(9);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
            seen.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(entity.metadata.row).toBeTypeOf("number");
                expect(entity.metadata.col).toBeTypeOf("number");
            }
        });

        expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: lines }, (_, i) => i));
    });

    it("matches the brute-force subset oracle", () => {
        const cases: EclatInput[] = [
            module.defaultInput as EclatInput,
            {
                transactions: [
                    [1, 2],
                    [2, 3],
                    [1, 3],
                ],
                minSupport: 2,
            },
            {
                transactions: [
                    [5, 6, 7, 8],
                    [5, 6],
                    [5, 7],
                    [6, 7],
                    [5, 6, 7],
                ],
                minSupport: 3,
            },
        ];
        for (const input of cases) {
            const frames = collect(input);
            const last = frames[frames.length - 1] as VisualFrame;
            const found = [...((last.meta.itemsets as string[]) ?? [])].sort();
            expect(found).toEqual(bruteForce(input));
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(module.defaultInput);
        const second = collect(module.defaultInput);
        expect(first.length).toBeLessThan(2000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
