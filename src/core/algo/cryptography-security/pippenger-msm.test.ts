/**
 * pippenger-msm.test.ts - Independent affine-curve oracle, bucket method
 * equivalence across window widths, group-axiom properties, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, {
    BASE,
    FIELD,
    bitLength,
    ecAdd,
    ecDouble,
    msmNaive,
    msmPippenger,
    scalarMul,
    type Point,
} from "./pippenger-msm";
import type { VisualFrame } from "@/types";

const A = 2;
const B = 3;

const modp = (value: number): number => ((value % FIELD) + FIELD) % FIELD;

/** Independent modular inverse by exhaustive search over the small field. */
function refInverse(value: number): number {
    const target = modp(value);
    for (let candidate = 1; candidate < FIELD; candidate += 1) {
        if (modp(candidate * target) === 1) return candidate;
    }
    throw new Error("no inverse");
}

/** Independent affine addition, written from the curve equation. */
function refAdd(left: Point, right: Point): Point {
    if (!left) return right;
    if (!right) return left;
    if (left.x === right.x && modp(left.y + right.y) === 0) return null;
    let slope: number;
    if (left.x === right.x && left.y === right.y) {
        slope = modp((3 * left.x * left.x + A) * refInverse(2 * left.y));
    } else {
        slope = modp((right.y - left.y) * refInverse(right.x - left.x));
    }
    const x = modp(slope * slope - left.x - right.x);
    return { x, y: modp(slope * (left.x - x) - left.y) };
}

/** Independent double-and-add scalar multiplication. */
function refMul(scalar: number, point: Point): Point {
    let result: Point = null;
    for (let i = 0; i < scalar; i += 1) result = refAdd(result, point);
    return result;
}

function refMsm(scalars: number[], points: Point[]): Point {
    let result: Point = null;
    for (let i = 0; i < scalars.length; i += 1) {
        result = refAdd(result, refMul(scalars[i] ?? 0, points[i] ?? null));
    }
    return result;
}

function samePoint(left: Point, right: Point): boolean {
    if (!left || !right) return left === right;
    return left.x === right.x && left.y === right.y;
}

function checkFrames(frames: VisualFrame[], buckets: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(buckets + 1);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("PippengerMSM", () => {
    const scalars = [13, 4, 21, 9, 2, 17];
    const points = [3, 11, 7, 19, 23, 5].map((k) => refMul(k, BASE));

    it("matches an independent naive multi-scalar sum for every window width", () => {
        const expected = refMsm(scalars, points);
        for (const window of [1, 2, 3, 4]) {
            expect(samePoint(msmPippenger(scalars, points, window), expected)).toBe(true);
        }
        expect(samePoint(msmNaive(scalars, points), expected)).toBe(true);
    });

    it("satisfies the group axioms on the toy curve", () => {
        const p = { x: 1, y: 43 };
        const q = { x: 3, y: 6 };
        const r = { x: 4, y: 47 };
        expect(samePoint(ecAdd(p, q), refAdd(p, q))).toBe(true);
        expect(samePoint(ecAdd(p, ecAdd(q, r)), ecAdd(ecAdd(p, q), r))).toBe(true);
        expect(samePoint(ecAdd(p, { x: p.x, y: modp(-p.y) }), null)).toBe(true);
        expect(samePoint(ecAdd(p, q), ecAdd(q, p))).toBe(true);
        expect(samePoint(ecDouble(p), ecAdd(p, p))).toBe(true);
        expect(samePoint(scalarMul(7, p), refMul(7, p))).toBe(true);
        expect(samePoint(scalarMul(3 + 5, p), ecAdd(scalarMul(3, p), scalarMul(5, p)))).toBe(true);
        expect(modp(BASE!.y * BASE!.y)).toBe(modp(BASE!.x ** 3 + A * BASE!.x + B));
    });

    it("agrees with the closed-form scalar when every point is a multiple of the base", () => {
        const multiples = [3, 11, 7, 19, 23, 5];
        const total = scalars.reduce((sum, value, i) => sum + value * (multiples[i] ?? 0), 0);
        const expected = refMul(total, BASE);
        expect(samePoint(msmPippenger(scalars, points, 3), expected)).toBe(true);
    });

    it("reports the bit length of the largest scalar", () => {
        expect(bitLength([1])).toBe(1);
        expect(bitLength([13, 4, 21])).toBe(5);
        expect(bitLength([255, 256])).toBe(9);
    });

    it("produces identical frames on every run", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("has well-formed frames and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 4);
        const last = frames[frames.length - 1];
        expect(last?.meta["matches"]).toBe(true);
        expect(last?.meta["done"]).toBe(true);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
