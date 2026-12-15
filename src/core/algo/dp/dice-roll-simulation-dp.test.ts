/**
 * dice-roll-simulation-dp.test.ts - Exhaustive sequence enumeration oracle,
 * frame shape, line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./dice-roll-simulation-dp";

/** Enumerate all 6^n sequences and keep those that respect every run limit. */
function brute(n: number, rollMax: number[]): number {
    const sequence = new Array<number>(n).fill(0);
    let count = 0;
    const visit = (position: number): void => {
        if (position === n) {
            count += 1;
            return;
        }
        for (let face = 0; face < 6; face += 1) {
            let run = 1;
            for (let back = position - 1; back >= 0 && sequence[back] === face; back -= 1) {
                run += 1;
            }
            if (run <= (rollMax[face] as number)) {
                sequence[position] = face;
                visit(position + 1);
            }
        }
    };
    visit(0);
    return count;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Dice Roll Simulation", () => {
    it("matches exhaustive enumeration for small inputs", () => {
        const cases: Array<{ n: number; rollMax: number[] }> = [
            { n: 2, rollMax: [1, 1, 1, 1, 1, 1] },
            { n: 2, rollMax: [1, 1, 2, 2, 2, 3] },
            { n: 4, rollMax: [2, 1, 3, 2, 1, 2] },
            { n: 5, rollMax: [1, 1, 2, 2, 2, 3] },
            { n: 5, rollMax: [3, 3, 3, 3, 3, 3] },
        ];
        for (const { n, rollMax } of cases) {
            const fs = frames({ n, rollMax });
            const last = fs[fs.length - 1];
            expect(Number(last?.meta["sequences"])).toBe(brute(n, rollMax));
        }
    });

    it("counts 30 sequences when two rolls must differ", () => {
        const fs = frames({ n: 2, rollMax: [1, 1, 1, 1, 1, 1] });
        expect(Number(fs[fs.length - 1]?.meta["sequences"])).toBe(30);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const fs = frames(mod.defaultInput);
        const pc = mod.pseudocode ?? [];
        expect(pc.length).toBeGreaterThanOrEqual(5);
        expect(pc.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        fs.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pc.length);
            used.add(frame.codeLineNumber as number);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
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
