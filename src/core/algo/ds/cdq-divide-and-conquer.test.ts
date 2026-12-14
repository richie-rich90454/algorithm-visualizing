/**
 * cdq-divide-and-conquer.test.ts - Independent cubic oracle, frame contract,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./cdq-divide-and-conquer";

function oracle(points: number[][]): number {
    const sorted = points
        .map(([x, y, z], index) => ({ x: x ?? 0, y: y ?? 0, z: z ?? 0, index }))
        .sort((a, b) => a.x - b.x || a.index - b.index);
    let count = 0;
    for (let i = 0; i < sorted.length; i += 1) {
        for (let j = i + 1; j < sorted.length; j += 1) {
            const a = sorted[i]!;
            const b = sorted[j]!;
            if (a.y <= b.y && a.z <= b.z) {
                count += 1;
            }
        }
    }
    return count;
}

function finalFrame(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

describe("CDQ Divide and Conquer", () => {
    it("matches the brute-force oracle on the default input", () => {
        const input = mod.defaultInput as { points: number[][] };
        expect(finalFrame(input).meta["answer"]).toBe(oracle(input.points));
    });

    it("matches the oracle when x values tie", () => {
        const points = [
            [2, 2, 2],
            [1, 1, 1],
            [2, 1, 2],
            [1, 2, 1],
            [3, 3, 3],
        ];
        expect(finalFrame({ points }).meta["answer"]).toBe(oracle(points));
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(typeof frame.meta).toBe("object");
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
