/**
 * spherical-harmonics.ts – The orthonormal basis of functions on the sphere.
 *
 * Real spherical harmonics separate into a polar factor, an associated
 * Legendre polynomial, and an azimuthal factor, cos(mφ) or sin(mφ). They are
 * the spherical analogue of Fourier modes and diagonalize the Laplace–Beltrami
 * operator on the sphere, which is why they appear in atomic orbitals, gravity
 * models, and lighting.
 *
 * Time O(L² · G) for maximum degree L and G grid directions, Space O(G).
 */
import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

const MAX_DEGREE = 3;
const N_THETA = 13;
const N_PHI = 16;

interface Direction {
    theta: number;
    phi: number;
}

const DIRECTIONS: Direction[] = [];
for (let i = 0; i < N_THETA; i += 1) {
    const theta = (Math.PI * i) / (N_THETA - 1);
    for (let j = 0; j < N_PHI; j += 1) {
        const phi = (2 * Math.PI * j) / N_PHI;
        DIRECTIONS.push({ theta, phi });
    }
}

function factorial(n: number): number {
    let out = 1;
    for (let i = 2; i <= n; i += 1) out *= i;
    return out;
}

/** Associated Legendre polynomial P_l^m(x), including the Condon–Shortley phase. */
export function associatedLegendre(l: number, m: number, x: number): number {
    if (m < 0 || m > l) return 0;
    let pmm = 1;
    if (m > 0) {
        const somx2 = Math.sqrt(Math.max(0, 1 - x * x));
        let fact = 1;
        for (let i = 1; i <= m; i += 1) {
            pmm *= -fact * somx2;
            fact += 2;
        }
    }
    if (l === m) return pmm;
    let pmmp1 = x * (2 * m + 1) * pmm;
    if (l === m + 1) return pmmp1;
    let pll = 0;
    for (let ll = m + 2; ll <= l; ll += 1) {
        pll = ((2 * ll - 1) * x * pmmp1 - (ll + m - 1) * pmm) / (ll - m);
        pmm = pmmp1;
        pmmp1 = pll;
    }
    return pll;
}

function normalization(l: number, m: number): number {
    return Math.sqrt(((2 * l + 1) / (4 * Math.PI)) * (factorial(l - m) / factorial(l + m)));
}

/**
 * Real spherical harmonic Y_l^m(θ, φ).
 *
 * Positive m uses cos(mφ), negative m uses sin(|m|φ), and m = 0 is the zonal
 * harmonic. The set is orthonormal on the sphere.
 */
export function realSphericalHarmonic(l: number, m: number, theta: number, phi: number): number {
    const am = Math.abs(m);
    if (am > l) return 0;
    const p = associatedLegendre(l, am, Math.cos(theta));
    const k = normalization(l, am);
    if (m === 0) return k * p;
    if (m > 0) return Math.SQRT2 * k * Math.cos(m * phi) * p;
    return Math.SQRT2 * k * Math.sin(am * phi) * p;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { maxDegree?: number } | null) ?? {};
    const maxDegree = Math.max(0, Math.min(3, task.maxDegree ?? MAX_DEGREE));
    let step = 0;

    const frame = (
        description: string,
        line: number,
        l: number,
        m: number,
        values: number[],
        mode: "single" | "sum",
    ): VisualFrame => {
        let maxAbs = 0;
        for (const v of values) maxAbs = Math.max(maxAbs, Math.abs(v));
        const entities: VisualEntity[] = DIRECTIONS.map((d, index) => {
            const value = values[index] as number;
            const state: VisualEntity["state"] =
                Math.abs(value) < 1e-12 ? "idle" : value > 0 ? "active" : "comparing";
            const size = 4 + (maxAbs > 0 ? 8 * Math.abs(value) / maxAbs : 0);
            return {
                id: `d-${index}`,
                type: "node",
                label: "",
                value,
                state: mode === "sum" ? "sorted" : state,
                x: d.phi * 3,
                y: d.theta * 3,
                width: size,
                height: size,
                metadata: { theta: d.theta, phi: d.phi, value, l, m },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { l, m, maxAbs, mode },
        };
    };

    const zeros = DIRECTIONS.map(() => 0);
    yield frame("Start with a direction on the unit sphere.", 0, -1, -1, zeros, "single");

    let first = true;
    for (let l = 0; l <= maxDegree; l += 1) {
        for (let m = -l; m <= l; m += 1) {
            const pValues = DIRECTIONS.map((d) =>
                associatedLegendre(l, Math.abs(m), Math.cos(d.theta)),
            );
            const k = normalization(l, Math.abs(m));
            const kValues = pValues.map((p) => k * p);
            const angular = DIRECTIONS.map((d) => {
                if (m === 0) return 1;
                const am = Math.abs(m);
                return Math.SQRT2 * (m > 0 ? Math.cos(am * d.phi) : Math.sin(am * d.phi));
            });
            const full = DIRECTIONS.map((d, i) => realSphericalHarmonic(l, m, d.theta, d.phi));
            if (first) {
                yield frame("Convert the direction to polar angle θ and azimuth φ.", 1, l, m, zeros, "single");
                yield frame("Evaluate the associated Legendre polynomial P_l^m(cos θ).", 2, l, m, pValues, "single");
                yield frame("Multiply by the normalization constant.", 3, l, m, kValues, "single");
                yield frame("Multiply by cos(mφ) or sin(mφ).", 4, l, m, DIRECTIONS.map((_, i) => (kValues[i] as number) * (angular[i] as number)), "single");
                first = false;
            }
            yield frame(`Color the sphere by the signed value of Y_${l}^${m}.`, 5, l, m, full, "single");
        }
    }

    const sumIndices: Array<[number, number]> = [
        [0, 0],
        [1, 0],
        [1, 1],
    ];
    const sum = DIRECTIONS.map(() => 0);
    for (let s = 0; s < sumIndices.length; s += 1) {
        const [l, m] = sumIndices[s] as [number, number];
        DIRECTIONS.forEach((d, i) => {
            sum[i] = (sum[i] as number) + realSphericalHarmonic(l, m, d.theta, d.phi);
        });
        yield frame(`Add Y_${l}^${m} to approximate a target function.`, 6, l, m, sum.map((v) => v), "sum");
    }

    yield frame("Done: the harmonics form an orthonormal basis.", 7, -1, -1, sum.map((v) => v), "sum");
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Just as a vibrating string splits into sine waves, a function on the sphere splits into spherical harmonics. Each harmonic has a degree l that controls how many nodal circles it has and an order m that controls how the pattern rotates around the pole. Adding them is like adding colors: enough terms approximate any smooth function on the sphere.",
        invariants: [
            "Each Y_l^m is an eigenfunction of the spherical Laplacian with eigenvalue −l(l+1).",
            "Y_l^m is zero when |m| > l.",
            "The harmonics are orthonormal under integration over the sphere.",
            "For each degree l, the sum over m of Y_l^m squared equals (2l+1)/(4π).",
        ],
        correctness:
            "The associated Legendre polynomials solve the polar part of Laplace's equation on the sphere, and the azimuthal factors cos(mφ), sin(mφ) solve the equatorial part. Their product is a separable solution, so each Y_l^m is an eigenfunction. The normalization constant makes the integral of the square over the sphere equal to one, and distinct (l, m) pairs are orthogonal because they belong to distinct eigenspaces or to orthogonal angular modes. The real combinations are linear combinations of the complex ones, so they inherit orthonormality.",
        complexityRationale:
            "There are about L² harmonics up to degree L. Each one is evaluated on G grid directions in constant time using the Legendre recurrence, so the total work is O(L²G). Only one frame's worth of values is held at a time, which is O(G) space.",
        uses: [
            "Atomic orbital visualization",
            "Gravity and magnetic field models of the Earth",
            "Precomputed spherical lighting (irradiance maps)",
            "Cosmological maps of the microwave background",
        ],
        references: [
            "Arfken, Weber, and Harris, Mathematical Methods for Physicists, 7th edition, Chapter 16",
            "Sloan, Stupid Spherical Harmonics Tricks, Wordware (2008)",
        ],
        workedExample:
            "For l = 0 the only harmonic is constant: Y_0^0 = 1/√(4π). For l = 1 there are three: one varying with cos θ and two varying with sin θ cos φ and sin θ sin φ. They are exactly the three coordinate functions scaled by √(3/4π), which is why a dipole field is a linear combination of them.",
    },
    id: "spherical-harmonics",
    name: "Spherical Harmonics",
    category: "geometry",
    complexity: { time: "O(L²G)", space: "O(G)" },
    defaultInput: { maxDegree: MAX_DEGREE },
    visualType: "graph",
    run,
    pseudocode: [
        "start with a direction on the unit sphere",
        "convert it to polar angle θ and azimuth φ",
        "evaluate the associated Legendre polynomial P_l^m(cos θ)",
        "multiply by the normalization constant",
        "multiply by cos(mφ) or sin(mφ)",
        "color the sphere by the signed value of Y_l^m",
        "add the harmonics to approximate a target function",
        "done: the harmonics form an orthonormal basis",
    ],
};

export default module;
