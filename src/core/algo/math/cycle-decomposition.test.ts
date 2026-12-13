/**
 * cycle-decomposition.test.ts – Independent cycle walk, inversion-parity sign
 * oracle, frame shape, determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./cycle-decomposition";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: walk cycles, take the lcm, and get the sign from inversions. */
function oracle(permutation: number[]) {
    const n = permutation.length;
    const seen = new Array<boolean>(n).fill(false);
    const lengths: number[] = [];
    for (let i = 0; i < n; i += 1) {
        if (seen[i]) {
            continue;
        }
        let length = 0;
        let j = i;
        while (!seen[j]) {
            seen[j] = true;
            length += 1;
            j = permutation[j] as number;
        }
        lengths.push(length);
    }
    const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
    const order = lengths.reduce((acc, length) => (acc / gcd(acc, length)) * length, 1);
    let inversions = 0;
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            if ((permutation[i] as number) > (permutation[j] as number)) {
                inversions += 1;
            }
        }
    }
    return {
        lengths: [...lengths].sort((a, b) => a - b).join(","),
        order,
        sign: inversions % 2 === 0 ? 1 : -1,
    };
}

describe("Cycle Decomposition", () => {
    it("matches the independent cycle and parity oracle", () => {
        const cases = [
            [3, 0, 4, 1, 2],
            [0, 1, 2, 3],
            [1, 2, 3, 4, 0],
            [1, 0, 3, 2],
            [2, 0, 1],
        ];
        for (const permutation of cases) {
            const frames = collect({ permutation });
            const last = frames[frames.length - 1];
            const expected = oracle(permutation);
            expect(last?.meta["lengths"], permutation.join(",")).toBe(expected.lengths);
            expect(last?.meta["order"], permutation.join(",")).toBe(expected.order);
            expect(last?.meta["sign"], permutation.join(",")).toBe(expected.sign);
        }
    });

    it("yields well-formed, in-range frames with every line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            for (const edge of frame.edges) {
                expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
            }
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
