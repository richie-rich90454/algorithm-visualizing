/**
 * menger-sponge.test.ts - Independent base-three oracle, cube count, frame
 * shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./menger-sponge";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: scan the full 3^n lattice and keep cubes with at most
 *  one base-three digit equal to 1 in any coordinate. */
function oracleCubes(level: number): string[] {
    const size = 3 ** level;
    const out: string[] = [];
    const digits = (value: number): number[] => {
        const result: number[] = [];
        let n = value;
        for (let i = 0; i < level; i += 1) {
            result.push(n % 3);
            n = Math.floor(n / 3);
        }
        return result;
    };
    for (let x = 0; x < size; x += 1) {
        for (let y = 0; y < size; y += 1) {
            for (let z = 0; z < size; z += 1) {
                const xs = digits(x);
                const ys = digits(y);
                const zs = digits(z);
                let survives = true;
                for (let i = 0; i < level; i += 1) {
                    const ones = [xs[i], ys[i], zs[i]].filter((d) => d === 1).length;
                    if (ones > 1) survives = false;
                }
                if (survives) out.push(`${x},${y},${z}`);
            }
        }
    }
    return out.sort();
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    const code = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
}

describe("Menger Sponge", () => {
    it("matches the independent base-three oracle", () => {
        for (const level of [1, 2]) {
            const frames = collect({ level });
            const last = frames.at(-1)!;
            const expected = oracleCubes(level);
            expect(last.meta["cubeCount"]).toBe(expected.length);
            expect(last.meta["cubeCount"]).toBe(20 ** level);
            expect(last.meta["cubes"]).toEqual(expected);
            expect(last.entities.length).toBe(expected.length);
        }
    });

    it("keeps every surviving cube on the 3^n lattice with unique ids", () => {
        const level = 2;
        const last = collect({ level }).at(-1)!;
        const ids = new Set(last.entities.map((entity) => entity.id));
        expect(ids.size).toBe(last.entities.length);
        for (const entity of last.entities) {
            const [x, y, z] = entity.value as [number, number, number];
            for (const coordinate of [x, y, z]) {
                expect(coordinate).toBeGreaterThanOrEqual(0);
                expect(coordinate).toBeLessThan(3 ** level);
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect());
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
