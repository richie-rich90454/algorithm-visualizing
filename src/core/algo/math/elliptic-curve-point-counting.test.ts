/**
 * elliptic-curve-point-counting.test.ts – Brute-force point enumeration
 * oracle, Hasse bound, frame shape, determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./elliptic-curve-point-counting";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: try every affine pair and add the point at infinity. */
function oracle(p: number, a: number, b: number): number {
    let count = 1;
    for (let x = 0; x < p; x += 1) {
        for (let y = 0; y < p; y += 1) {
            const lhs = (y * y) % p;
            const rhs = (((x * x * x + a * x + b) % p) + p) % p;
            if (lhs === rhs) {
                count += 1;
            }
        }
    }
    return count;
}

describe("Elliptic Curve Point Counting", () => {
    it("matches brute-force enumeration for several small curves", () => {
        const cases: Array<[number, number, number]> = [
            [17, 2, 2],
            [11, 1, 6],
            [23, 1, 1],
            [13, 0, 1],
        ];
        for (const [p, a, b] of cases) {
            const frames = collect({ p, a, b });
            const last = frames[frames.length - 1];
            expect(last?.meta["count"], `curve ${p}/${a}/${b}`).toBe(oracle(p, a, b));
            expect(last?.meta["hasseOk"], `curve ${p}/${a}/${b}`).toBe(true);
        }
    });

    it("yields well-formed, in-range frames with every line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });
});
