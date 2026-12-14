/** Correctness against a semiperimeter oracle, frame shape, termination, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./heronian-triangles";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

/** Independent oracle through the semiperimeter form of Heron's formula. */
function oracle(limit: number): number[][] {
    const found: number[][] = [];
    for (let a = 1; a <= limit; a += 1) {
        for (let b = a; b <= limit; b += 1) {
            for (let c = b; c <= limit; c += 1) {
                if (a + b + c > limit) break;
                if ((a + b + c) % 2 !== 0) continue;
                const s = (a + b + c) / 2;
                const areaSquared = s * (s - a) * (s - b) * (s - c);
                if (areaSquared <= 0) continue;
                const root = Math.round(Math.sqrt(areaSquared));
                if (root * root === areaSquared) found.push([a, b, c, root]);
            }
        }
    }
    return found;
}

describe("Heronian Triangles", () => {
    for (const limit of [12, 30, 50, 80]) {
        it(`matches the semiperimeter oracle up to perimeter ${limit}`, () => {
            const frames = [...mod.run({ limit })];
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["triangles"]).toEqual(oracle(limit));
        });
    }

    it("contains the classic triangles", () => {
        const frames = [...mod.run({ limit: 50 })];
        const triangles = frames[frames.length - 1]?.meta["triangles"] as number[][];
        expect(triangles).toContainEqual([3, 4, 5, 6]);
        expect(triangles).toContainEqual([13, 14, 15, 84]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });
});
