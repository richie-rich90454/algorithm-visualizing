/**
 * spherical-harmonics.test.ts – Numerical orthonormality, addition theorem, determinism.
 */
import { describe, expect, it } from "vitest";
import mod, { realSphericalHarmonic } from "./spherical-harmonics";

interface Quadrature {
    x: number[];
    w: number[];
}

function gaussLegendre(n: number): Quadrature {
    const x: number[] = [];
    const w: number[] = [];
    for (let i = 0; i < n; i += 1) {
        let z = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5));
        let derivative = 0;
        for (let iter = 0; iter < 100; iter += 1) {
            let p0 = 1;
            let p1 = z;
            for (let k = 2; k <= n; k += 1) {
                const p2 = ((2 * k - 1) * z * p1 - (k - 1) * p0) / k;
                p0 = p1;
                p1 = p2;
            }
            derivative = (n * (z * p1 - p0)) / (z * z - 1);
            const dz = p1 / derivative;
            z -= dz;
            if (Math.abs(dz) < 1e-15) break;
        }
        x.push(z);
        w.push(2 / ((1 - z * z) * derivative * derivative));
    }
    return { x, w };
}

const QUAD = gaussLegendre(20);
const N_PHI = 64;

function inner(a: [number, number], b: [number, number]): number {
    let sum = 0;
    const dphi = (2 * Math.PI) / N_PHI;
    for (let i = 0; i < QUAD.x.length; i += 1) {
        const theta = Math.acos(QUAD.x[i] as number);
        for (let j = 0; j < N_PHI; j += 1) {
            const phi = (j + 0.5) * dphi;
            sum +=
                realSphericalHarmonic(a[0], a[1], theta, phi) *
                realSphericalHarmonic(b[0], b[1], theta, phi) *
                (QUAD.w[i] as number) *
                dphi;
        }
    }
    return sum;
}

const HARMONICS: Array<[number, number]> = [];
for (let l = 0; l <= 3; l += 1) for (let m = -l; m <= l; m += 1) HARMONICS.push([l, m]);

function frames() {
    return Array.from(mod.run(mod.defaultInput));
}

describe("SphericalHarmonics", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames();
        expect(all.length).toBeGreaterThan(10);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("graph");
        });
    });

    it("references every pseudocode line", () => {
        const seen = new Set(frames().map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(seen.has(i)).toBe(true);
    });

    it("is orthonormal under integration over the sphere", () => {
        for (const a of HARMONICS) {
            for (const b of HARMONICS) {
                const expected = a[0] === b[0] && a[1] === b[1] ? 1 : 0;
                expect(inner(a, b)).toBeCloseTo(expected, 8);
            }
        }
    });

    it("satisfies the addition theorem for every degree", () => {
        for (const theta of [0.3, 1.1, 2.4]) {
            for (const phi of [0.2, 1.7, 4.5]) {
                for (let l = 0; l <= 3; l += 1) {
                    let sum = 0;
                    for (let m = -l; m <= l; m += 1) sum += realSphericalHarmonic(l, m, theta, phi) ** 2;
                    expect(sum).toBeCloseTo((2 * l + 1) / (4 * Math.PI), 10);
                }
            }
        }
    });

    it("shows the same values the evaluator returns", () => {
        const all = frames();
        const target = all.find((f) => Number(f.meta.l) === 2 && Number(f.meta.m) === -1 && f.codeLineNumber === 5);
        expect(target).toBeDefined();
        for (const node of target?.entities ?? []) {
            const expected = realSphericalHarmonic(
                2,
                -1,
                Number(node.metadata.theta),
                Number(node.metadata.phi),
            );
            expect(Number(node.metadata.value)).toBeCloseTo(expected, 12);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
