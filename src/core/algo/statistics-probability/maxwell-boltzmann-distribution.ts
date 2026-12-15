/**
 * maxwell-boltzmann-distribution.ts - Maxwell-Boltzmann Speed Distribution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In an ideal gas at equilibrium the molecular speeds follow the
 * Maxwell-Boltzmann law. Writing a = sqrt(kT / m) for the speed scale, the
 * density of a speed v is f(v) = sqrt(2 / pi) * v^2 * exp(-v^2 / (2 a^2)) / a^3.
 * This module evaluates that density on a grid of speed bins, normalizes the
 * bins into a discrete distribution, and reports the mode, mean, and rms
 * speeds, which are a*sqrt(2), 2a*sqrt(2/pi), and a*sqrt(3).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(bins) to evaluate and normalize every bin
 *   Space: O(bins) for the densities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per speed bin.
 *   - The bin being evaluated is yellow; finished bins are green.
 *   - Meta carries the density, the normalized pmf, and the summary speeds.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SpeedInput {
    temperature?: number;
    mass?: number;
    bins?: number;
}

/** Maxwell-Boltzmann density at speed v for scale a. */
function density(v: number, a: number): number {
    if (a <= 0) return 0;
    return Math.sqrt(2 / Math.PI) * v * v * Math.exp(-(v * v) / (2 * a * a)) / (a * a * a);
}

function makeBars(values: Array<number | null>, current: number, done: boolean): VisualEntity[] {
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (done || index < current) state = "sorted";
        else if (index === current) state = "comparing";
        return {
            id: `bin-${index}`,
            type: "bar" as const,
            label: value === null ? `v${index}` : value.toFixed(4),
            value: value ?? 0,
            state,
            x: index,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

/** The Maxwell-Boltzmann generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SpeedInput | null) ?? {};
    const temperature = typeof task.temperature === "number" ? Math.max(1e-6, task.temperature) : 1;
    const mass = typeof task.mass === "number" ? Math.max(1e-6, task.mass) : 1;
    const bins = Math.max(4, Math.min(40, Math.floor(typeof task.bins === "number" ? task.bins : 10)));
    const a = Math.sqrt(temperature / mass);
    const vMax = 4 * a;
    const dv = vMax / bins;

    const raw: number[] = [];
    let total = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(new Array<number | null>(bins).fill(null), -1, false),
        edges: [],
        description: `Maxwell-Boltzmann with temperature ${temperature} and mass ${mass}, so the speed scale is ${a.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { a, bins, vMax, temperature, mass },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(new Array<number | null>(bins).fill(null), -1, false),
        edges: [],
        description: `Place ${bins} speed bins of width ${dv.toFixed(4)} from 0 to ${vMax.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { a, bins, vMax, dv },
    };
    step += 1;

    for (let k = 0; k < bins; k += 1) {
        const v = (k + 0.5) * dv;
        const value = density(v, a);
        raw.push(value);
        const display = [...raw, ...new Array<number | null>(bins - k - 1).fill(null)];
        yield {
            stepNumber: step,
            entities: makeBars(display, k, false),
            edges: [],
            description: `Bin ${k} at speed ${v.toFixed(3)}: density ${value.toFixed(5)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { a, bins, vMax, dv, density: [...raw] },
        };
        step += 1;
    }

    total = raw.reduce((sum, value) => sum + value, 0);
    yield {
        stepNumber: step,
        entities: makeBars(raw, bins, false),
        edges: [],
        description: `Accumulated total mass ${total.toFixed(5)} over all bins.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { a, bins, vMax, dv, density: [...raw], total },
    };
    step += 1;

    const pmf = raw.map((value) => (total > 0 ? value / total : 0));
    yield {
        stepNumber: step,
        entities: makeBars(pmf, bins, false),
        edges: [],
        description: `Normalize the bins; the discrete distribution sums to ${pmf.reduce((x, y) => x + y, 0).toFixed(5)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { a, bins, vMax, dv, density: [...raw], total, pmf },
    };
    step += 1;

    let modeBin = 0;
    for (let k = 1; k < raw.length; k += 1) if ((raw[k] ?? 0) > (raw[modeBin] ?? 0)) modeBin = k;
    const mode = a * Math.sqrt(2);
    yield {
        stepNumber: step,
        entities: makeBars(pmf, modeBin, false),
        edges: [],
        description: `Peak bin ${modeBin}; the continuous mode is ${mode.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { a, bins, vMax, dv, pmf, mode, modeBin },
    };
    step += 1;

    const mean = 2 * a * Math.sqrt(2 / Math.PI);
    const rms = a * Math.sqrt(3);
    yield {
        stepNumber: step,
        entities: makeBars(pmf, bins, false),
        edges: [],
        description: `Mean speed ${mean.toFixed(4)}, rms speed ${rms.toFixed(4)}, mode ${mode.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { a, bins, vMax, dv, pmf, mode, mean, rms },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(pmf, bins, true),
        edges: [],
        description: `Done: ${bins} bins, mode ${mode.toFixed(4)} < mean ${mean.toFixed(4)} < rms ${rms.toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { a, bins, vMax, dv, pmf, mode, mean, rms, done: true },
    };
}

/** The Maxwell-Boltzmann module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Molecules in a gas bounce around with a spread of speeds. Slow speeds are unlikely because there are few ways to have almost no motion, and very fast speeds are unlikely because they need a lot of energy. The Maxwell-Boltzmann curve is the compromise: it rises like v squared, from the number of velocity directions, and falls like a Gaussian tail, from the energy cost.",
        invariants: [
            "The density is nonnegative and integrates to one over all positive speeds.",
            "The mode a*sqrt(2) is always below the mean 2a*sqrt(2/pi), which is below the rms a*sqrt(3).",
            "The density depends on temperature and mass only through the scale a = sqrt(T/m).",
        ],
        correctness:
            "Each velocity component of an ideal gas molecule is an independent normal with variance kT/m, so the velocity vector has a rotationally symmetric density. The speed is the length of that vector, and integrating the joint density over a spherical shell of radius v multiplies the normal density by the shell's surface area, which is proportional to v squared. That gives the stated v squared times Gaussian form, and the constant sqrt(2/pi)/a^3 makes it integrate to one.",
        complexityRationale:
            "One exponential per bin plus a normalization pass is O(bins) time, and storing the densities and the pmf is O(bins) space.",
        uses: [
            "Kinetic theory of gases and reaction-rate estimates",
            "Molecular dynamics and Monte Carlo physics simulations",
            "Teaching how temperature reshapes a continuous distribution",
        ],
        references: [
            "Maxwell, Illustrations of the Dynamical Theory of Gases, 1860",
            "Boltzmann, Weitere Studien uber das Warmegleichgewicht unter Gasmolekulen, 1872",
            "Reif, Fundamentals of Statistical and Thermal Physics, 1965",
        ],
        workedExample:
            "With a = 1 the mode is 1.414, the mean is about 1.596, and the rms is 1.732. The density at v = 1 is sqrt(2/pi) * exp(-0.5) ≈ 0.484, while at v = 4 it is about 0.0043, so the bins past three times the scale carry almost no mass.",
    },
    id: "maxwell-boltzmann-distribution",
    name: "Maxwell-Boltzmann Distribution",
    category: "statistics-probability",
    complexity: { time: "O(bins)", space: "O(bins)" },
    defaultInput: { temperature: 1, mass: 1, bins: 10 },
    visualType: "array",
    run,
    pseudocode: [
        "set the speed scale a from temperature and particle mass",
        "place speed bins from zero to four times a",
        "for each bin center v compute the density",
        "store the density and accumulate the total mass",
        "normalize the bins into a discrete distribution",
        "locate the peak bin as the mode",
        "compute the mean and rms speeds from a",
        "done: report the distribution and its statistics",
    ],
};

export default module;
