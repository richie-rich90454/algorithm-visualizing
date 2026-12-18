/** Independent Durand–Kerner root count, frame shape, determinism, and termination for Routh–Hurwitz. */
import { describe, expect, it } from "vitest";
import mod from "./routh-hurwitz-stability";
import type { VisualFrame } from "@/types";

interface Complex {
    re: number;
    im: number;
}

const add = (a: Complex, b: Complex): Complex => ({ re: a.re + b.re, im: a.im + b.im });
const sub = (a: Complex, b: Complex): Complex => ({ re: a.re - b.re, im: a.im - b.im });
const mul = (a: Complex, b: Complex): Complex => ({
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
});
const div = (a: Complex, b: Complex): Complex => {
    const d = b.re * b.re + b.im * b.im;
    return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
};
const abs = (a: Complex): number => Math.hypot(a.re, a.im);

function evaluate(coefficients: number[], z: Complex): Complex {
    return coefficients.reduce<Complex>(
        (acc, coefficient) => add(mul(acc, z), { re: coefficient, im: 0 }),
        { re: 0, im: 0 },
    );
}

/** Durand–Kerner simultaneously approximates every root of a real polynomial. */
function numericRoots(input: number[]): Complex[] {
    const coefficients = [...input];
    while (coefficients.length > 1 && coefficients[0] === 0) coefficients.shift();
    const degree = coefficients.length - 1;
    if (degree <= 0) return [];
    const leading = coefficients[0] ?? 1;
    const radius = 1 + Math.max(...coefficients.slice(1).map((value) => Math.abs(value / leading)));
    const guesses: Complex[] = Array.from({ length: degree }, (_, k) => ({
        re: radius * Math.cos((2 * Math.PI * k) / degree + 0.5),
        im: radius * Math.sin((2 * Math.PI * k) / degree + 0.5),
    }));
    for (let iteration = 0; iteration < 500; iteration += 1) {
        let moved = 0;
        for (let i = 0; i < degree; i += 1) {
            const zi = guesses[i] as Complex;
            let denominator: Complex = { re: 1, im: 0 };
            for (let j = 0; j < degree; j += 1) {
                if (i !== j) denominator = mul(denominator, sub(zi, guesses[j] as Complex));
            }
            if (abs(denominator) < 1e-14) continue;
            const delta = div(evaluate(coefficients, zi), denominator);
            guesses[i] = sub(zi, delta);
            moved = Math.max(moved, abs(delta));
        }
        if (moved < 1e-12) break;
    }
    return guesses;
}

function rightHalfPlane(coefficients: number[]): number {
    return numericRoots(coefficients).filter((root) => root.re > 1e-5).length;
}

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage)
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Routh–Hurwitz Stability", () => {
    const cases = [
        [1, 6, 11, 6],
        [1, 4, 1, -6],
        [1, -2, 5],
        [1, 0, -1],
        [1, 0, 0, -1],
        [1, 0, 1, 1],
        [2, 4, 6],
        [-1, -6, -11, -6],
        [1, 2, 2, 1],
    ];

    for (const coefficients of cases) {
        it(`counts right-half-plane roots of [${coefficients.join(", ")}]`, () => {
            const frames = [...mod.run({ coefficients })];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["rightHalfPlane"]).toBe(rightHalfPlane(coefficients));
            expect(final?.["stable"]).toBe(rightHalfPlane(coefficients) === 0);
        });
    }

    it("uses epsilon when a leading entry vanishes", () => {
        const frames = [...mod.run({ coefficients: [1, 0, 1, 1] })];
        expect(frames[frames.length - 1]?.meta["usedEpsilon"]).toBe(true);
    });

    it("flags a zero row as marginal rather than stable", () => {
        // s^3 + s^2 + s + 1 = (s + 1)(s^2 + 1) has roots on the imaginary axis.
        const frames = [...mod.run({ coefficients: [1, 1, 1, 1] })];
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["marginal"]).toBe(true);
        expect(final?.["signChanges"]).toBe(0);
        expect(final?.["stable"]).toBe(false);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
