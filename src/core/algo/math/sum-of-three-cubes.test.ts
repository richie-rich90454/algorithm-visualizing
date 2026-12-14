/** Reported triples checked by direct evaluation, plus obstruction, frame shape, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./sum-of-three-cubes";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function final(input: unknown = mod.defaultInput): VisualFrame {
    return frames(input).at(-1) as VisualFrame;
}

describe("Sum of Three Cubes", () => {
    it("reports a triple that really sums to n", () => {
        for (const n of [1, 2, 3, 6, 7, 8, 9]) {
            const last = final({ n, limit: 6 });
            const triple = String(last.meta["solution"] ?? "").split(",").map(Number);
            expect(triple.length).toBe(3);
            const [x = 0, y = 0, z = 0] = triple;
            expect(x ** 3 + y ** 3 + z ** 3).toBe(n);
        }
    });

    it("refuses n congruent to 4 or 5 modulo 9", () => {
        for (const n of [4, 5, 13, 14]) {
            const last = final({ n, limit: 4 });
            expect(last.meta["found"]).toBe(false);
            expect(last.description).toContain("no solution");
        }
    });

    it("reports no solution when the limit is too small", () => {
        const last = final({ n: 6, limit: 0 });
        expect(last.meta["found"]).toBe(false);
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
