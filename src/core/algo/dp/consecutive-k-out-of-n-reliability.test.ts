/**
 * consecutive-k-out-of-n-reliability.test.ts – Run-length DP checked against
 * exhaustive enumeration of component states.
 */

import { describe, expect, it } from "vitest";
import mod from "./consecutive-k-out-of-n-reliability";

/** Independent oracle: enumerate all 2^n masks and weight survivors. */
function bruteReliability(n: number, k: number, p: number): number {
    const q = 1 - p;
    let total = 0;
    for (let mask = 0; mask < (1 << n); mask += 1) {
        let run = 0;
        let failed = 0;
        let survives = true;
        for (let i = 0; i < n; i += 1) {
            if ((mask & (1 << i)) !== 0) {
                run += 1;
                failed += 1;
                if (run >= k) {
                    survives = false;
                    break;
                }
            } else {
                run = 0;
            }
        }
        if (survives) {
            total += Math.pow(p, n - failed) * Math.pow(q, failed);
        }
    }
    return total;
}

function collect(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function finalReliability(input: unknown = mod.defaultInput): number {
    const frames = collect(input);
    const last = frames[frames.length - 1];
    return (last?.meta.reliability as number) ?? -1;
}

describe("ConsecutiveKOutOfNReliability", () => {
    it("matches exhaustive enumeration on the default input", () => {
        expect(finalReliability()).toBeCloseTo(bruteReliability(8, 3, 0.9), 10);
    });

    it("matches exhaustive enumeration on several systems", () => {
        const cases: Array<{ n: number; k: number; p: number }> = [
            { n: 4, k: 2, p: 0.8 },
            { n: 5, k: 5, p: 0.5 },
            { n: 1, k: 1, p: 0.7 },
            { n: 6, k: 2, p: 0.95 },
            { n: 7, k: 4, p: 0.6 },
            { n: 3, k: 2, p: 1 },
            { n: 3, k: 2, p: 0 },
        ];
        for (const testCase of cases) {
            const frames = collect(testCase);
            const last = frames[frames.length - 1];
            expect(last?.meta.reliability).toBeCloseTo(
                bruteReliability(testCase.n, testCase.k, testCase.p),
                10,
            );
        }
    });

    it("emits cell entities with row and column metadata", () => {
        for (const frame of collect()) {
            expect(frame.layout).toBe("grid");
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata.row).toBe("number");
                expect(typeof entity.metadata.col).toBe("number");
            }
        }
    });

    it("terminates after finitely many frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        const declared = new Set((mod.pseudocode ?? []).map((_, index) => index));
        expect(used).toEqual(declared);
    });
});
