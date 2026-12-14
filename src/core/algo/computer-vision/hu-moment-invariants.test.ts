/**
 * hu-moment-invariants.test.ts - Binomial-expansion moment oracle, geometric
 * invariance, the symmetric square case, frame shape, coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./hu-moment-invariants";
import type { VisualFrame } from "@/types";

type Point = [number, number];

const input = mod.defaultInput as { points: Point[] };

function framesOf(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function lastInvariants(value: unknown = mod.defaultInput): number[] {
    return framesOf(value).at(-1)?.meta["invariants"] as number[];
}

const choose = (n: number, k: number): number => {
    let result = 1;
    for (let i = 1; i <= k; i += 1) result = (result * (n - k + i)) / i;
    return result;
};

/** Independent oracle: central moments from raw ones by binomial expansion. */
function oracleInvariants(points: Point[]): number[] {
    const raw = (p: number, q: number): number =>
        points.reduce((sum, [x, y]) => sum + x ** p * y ** q, 0);
    const mass = raw(0, 0);
    const cx = raw(1, 0) / mass;
    const cy = raw(0, 1) / mass;
    const mu = (p: number, q: number): number => {
        let total = 0;
        for (let i = 0; i <= p; i += 1) {
            for (let j = 0; j <= q; j += 1) {
                total +=
                    choose(p, i) *
                    choose(q, j) *
                    (-cx) ** (p - i) *
                    (-cy) ** (q - j) *
                    raw(i, j);
            }
        }
        return total;
    };
    const eta = (p: number, q: number): number => mu(p, q) / mass ** (1 + (p + q) / 2);
    const e20 = eta(2, 0);
    const e02 = eta(0, 2);
    const e11 = eta(1, 1);
    const e30 = eta(3, 0);
    const e21 = eta(2, 1);
    const e12 = eta(1, 2);
    const e03 = eta(0, 3);
    return [
        e20 + e02,
        (e20 - e02) ** 2 + 4 * e11 ** 2,
        (e30 - 3 * e12) ** 2 + (3 * e21 - e03) ** 2,
        (e30 + e12) ** 2 + (e21 + e03) ** 2,
        (e30 - 3 * e12) * (e30 + e12) * ((e30 + e12) ** 2 - 3 * (e21 + e03) ** 2) +
            (3 * e21 - e03) * (e21 + e03) * (3 * (e30 + e12) ** 2 - (e21 + e03) ** 2),
        (e20 - e02) * ((e30 + e12) ** 2 - (e21 + e03) ** 2) + 4 * e11 * (e30 + e12) * (e21 + e03),
        (3 * e21 - e03) * (e30 + e12) * ((e30 + e12) ** 2 - 3 * (e21 + e03) ** 2) -
            (e30 - 3 * e12) * (e21 + e03) * (3 * (e30 + e12) ** 2 - (e21 + e03) ** 2),
    ];
}

const rotate = ([x, y]: Point, angle: number): Point => [
    x * Math.cos(angle) - y * Math.sin(angle),
    x * Math.sin(angle) + y * Math.cos(angle),
];

describe("Hu moment invariants", () => {
    it("matches the binomial-expansion oracle", () => {
        const ours = lastInvariants();
        const expected = oracleInvariants(input.points);
        ours.forEach((value, index) => expect(value).toBeCloseTo(expected[index] as number, 6));
    });

    it("is unchanged by translation and rotation and scales with known powers", () => {
        const base = lastInvariants();
        const moved = lastInvariants({ points: input.points.map(([x, y]) => [x + 10, y - 3]) });
        const turned = lastInvariants({ points: input.points.map((point) => rotate(point, 0.7)) });
        const factor = 2.5;
        const scaled = lastInvariants({ points: input.points.map(([x, y]) => [x * factor, y * factor]) });
        const exponents = [2, 4, 6, 6, 12, 8, 12];
        for (let k = 0; k < 7; k += 1) {
            expect(moved[k]).toBeCloseTo(base[k] as number, 6);
            expect(turned[k]).toBeCloseTo(base[k] as number, 6);
            expect(scaled[k] as number).toBeCloseTo((base[k] as number) * factor ** (exponents[k] as number), 4);
        }
    });

    it("flips only h7 under a reflection", () => {
        const base = lastInvariants();
        const mirrored = lastInvariants({ points: input.points.map(([x, y]) => [-x, y]) });
        for (let k = 0; k < 6; k += 1) expect(mirrored[k]).toBeCloseTo(base[k] as number, 6);
        expect(mirrored[6]).toBeCloseTo(-(base[6] as number), 6);
        expect(Math.abs(base[6] as number)).toBeGreaterThan(1e-6);
    });

    it("gives h1 = 1/2 and all other invariants zero on a centered square", () => {
        const square: Point[] = [
            [1, 1],
            [1, -1],
            [-1, 1],
            [-1, -1],
        ];
        const values = lastInvariants({ points: square });
        expect(values[0]).toBeCloseTo(0.5, 12);
        for (let k = 1; k < 7; k += 1) expect(values[k]).toBeCloseTo(0, 12);
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = framesOf();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        for (const [index, frame] of frames.entries()) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(input.points.length + 7);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
