/**
 * radiosity.ts - Progressive Radiosity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Radiosity is the view-independent part of global illumination: light that
 * bounces off diffuse surfaces. A scene is split into patches, and the share of
 * light leaving patch i that lands on patch j is a form factor F[i][j]. With
 * emittance E and reflectance rho the equilibrium radiosities satisfy
 *
 *   B_j = E_j + rho_j · sum_i B_i · F[i][j]
 *
 * The progressive (shooting) solver avoids solving that dense system directly.
 * It repeatedly lets the patch holding the most unshot energy shoot it: the
 * energy delta is distributed as delta · F[i][j] · rho[j] to every patch j,
 * which both brightens j and gives it new energy to shoot later. Because the
 * brightest patch always shoots first, the picture looks right after very few
 * passes and converges to the exact solution.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P · N) for P shooting passes over N patches
 *   Space: O(N^2) for the form-factor matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per patch showing its current radiosity.
 *   - The shooting patch is YELLOW (comparing).
 *   - Receiving patches are BLUE (visited); dark patches stay GRAY (idle).
 *   - meta carries the radiosities, unshot energy, and the iteration count.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    formFactors?: number[][];
    emittance?: number[];
    reflectance?: number[];
    tolerance?: number;
    maxIterations?: number;
}

const DEFAULT_FORM_FACTORS = [
    [0, 0.5, 0.3, 0.2],
    [0.4, 0, 0.4, 0.2],
    [0.2, 0.3, 0, 0.5],
    [0.3, 0.2, 0.5, 0],
];
const DEFAULT_EMITTANCE = [1, 0, 0, 0];
const DEFAULT_REFLECTANCE = [0.5, 0.5, 0.5, 0.5];
const DEFAULT_TOLERANCE = 1e-3;
const DEFAULT_MAX_ITERATIONS = 12;

function clamp(value: unknown, fallback: number, min: number, max: number): number {
    return typeof value === "number" && Number.isFinite(value)
        ? Math.max(min, Math.min(max, value))
        : fallback;
}

function normalize(input: unknown): {
    formFactors: number[][];
    emittance: number[];
    reflectance: number[];
    tolerance: number;
    maxIterations: number;
} {
    const task = (input as Task | null) ?? {};
    const size =
        Array.isArray(task.formFactors) && task.formFactors.length > 0
            ? task.formFactors.length
            : DEFAULT_FORM_FACTORS.length;
    const formFactors: number[][] = Array.from({ length: size }, (_unused, i) =>
        Array.from({ length: size }, (_unused2, j) =>
            clamp(task.formFactors?.[i]?.[j], DEFAULT_FORM_FACTORS[i]?.[j] ?? 0, 0, 1),
        ),
    );
    const emittance = Array.from({ length: size }, (_unused, i) =>
        clamp(task.emittance?.[i], DEFAULT_EMITTANCE[i] ?? 0, 0, 100),
    );
    const reflectance = Array.from({ length: size }, (_unused, i) =>
        clamp(task.reflectance?.[i], DEFAULT_REFLECTANCE[i] ?? 0.5, 0, 0.99),
    );
    return {
        formFactors,
        emittance,
        reflectance,
        tolerance: clamp(task.tolerance, DEFAULT_TOLERANCE, 1e-12, 1),
        maxIterations: Math.max(
            1,
            Math.min(200, Math.round(clamp(task.maxIterations, DEFAULT_MAX_ITERATIONS, 1, 200))),
        ),
    };
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { formFactors, emittance, reflectance, tolerance, maxIterations } = normalize(input);
    const n = formFactors.length;
    const radiosity = emittance.map((value) => value);
    const unshot = emittance.map((value) => value);

    let iteration = 0;
    let shooting = -1;
    let receiving = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const maxUnshot = Math.max(...unshot, 0);
        const entities: VisualEntity[] = radiosity.map((value, index) => {
            let state: EntityState = value > 0 ? "visited" : "idle";
            if (index === shooting) state = "comparing";
            else if (index === receiving) state = "active";
            return {
                id: `patch-${index}`,
                type: "cell" as const,
                label: `${index}: ${value.toFixed(3)}`,
                value: round6(value),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, unshot: round6(unshot[index] ?? 0) },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: 1,
                cols: n,
                radiosity: radiosity.map(round6),
                unshot: unshot.map(round6),
                iteration,
                maxUnshot: round6(maxUnshot),
                ...extra,
            },
        };
    };

    yield frame(`Read ${n} patches, their form factors, emittance, and reflectance.`, 0, {
        emittance: [...emittance],
        reflectance: [...reflectance],
    });

    yield frame(
        `Initialize radiosity B = E and unshot energy U = E: [${emittance.join(", ")}].`,
        1,
    );

    while (iteration < maxIterations) {
        iteration += 1;
        yield frame(`Iteration ${iteration}: shoot the most energetic patch.`, 2);

        let index = 0;
        for (let k = 1; k < n; k += 1) {
            if ((unshot[k] ?? 0) > (unshot[index] ?? 0)) index = k;
        }
        shooting = index;
        yield frame(`Patch ${index} has the largest unshot energy.`, 2, { patch: index });

        const delta = unshot[index] ?? 0;
        unshot[index] = 0;
        yield frame(`Delta = ${delta.toFixed(4)}; patch ${index} has now shot all its energy.`, 2, {
            patch: index,
            delta: round6(delta),
        });

        yield frame(`Distribute the shot energy to every patch j.`, 2);
        for (let j = 0; j < n; j += 1) {
            receiving = j;
            const transfer = delta * (formFactors[index]?.[j] ?? 0) * (reflectance[j] ?? 0);
            yield frame(
                `Transfer to ${j}: ${delta.toFixed(4)} · F[${index}][${j}] · ${reflectance[j]} = ${transfer.toFixed(4)}.`,
                3,
                { from: index, to: j, transfer: round6(transfer) },
            );
            radiosity[j] = (radiosity[j] ?? 0) + transfer;
            unshot[j] = (unshot[j] ?? 0) + transfer;
            yield frame(
                `Patch ${j} now has B = ${(radiosity[j] ?? 0).toFixed(4)} and U = ${(unshot[j] ?? 0).toFixed(4)}.`,
                4,
                {
                    to: j,
                },
            );
        }
        receiving = -1;
        shooting = -1;

        const maxUnshot = Math.max(...unshot, 0);
        if (maxUnshot < tolerance) {
            yield frame(
                `Largest unshot ${maxUnshot.toFixed(6)} is below the tolerance ${tolerance}; stop.`,
                5,
                {
                    converged: true,
                },
            );
            break;
        }
        yield frame(
            `Largest unshot ${maxUnshot.toFixed(6)} is still above ${tolerance}; shoot again.`,
            5,
            {
                converged: false,
            },
        );
    }

    yield frame(
        `Done: equilibrium radiosity [${radiosity.map((v) => v.toFixed(4)).join(", ")}] after ${iteration} iteration(s).`,
        6,
        { converged: Math.max(...unshot, 0) < tolerance },
    );
}

const module: AlgorithmModule = {
    id: "radiosity",
    name: "Progressive Radiosity",
    category: "computer-graphics",
    complexity: { time: "O(P·N)", space: "O(N^2)" },
    defaultInput: {
        formFactors: DEFAULT_FORM_FACTORS,
        emittance: [...DEFAULT_EMITTANCE],
        reflectance: [...DEFAULT_REFLECTANCE],
        tolerance: DEFAULT_TOLERANCE,
        maxIterations: DEFAULT_MAX_ITERATIONS,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the form factors F, emittance E, and reflectance rho",
        "initialize radiosity B <- E and unshot energy U <- E",
        "repeat until the radiosity converges; choose the patch i with the largest unshot energy; delta <- U[i]; U[i] <- 0; for every patch j",
        "transfer <- delta · F[i][j] · rho[j]",
        "B[j] <- B[j] + transfer; U[j] <- U[j] + transfer",
        "until the largest unshot energy is below the tolerance",
        "done: report the equilibrium radiosity",
    ],
    education: {
        intuition:
            "Light in a diffuse room bounces forever, and each bounce depends on every surface at once. Rather than solve all of that simultaneously, shooting starts with the brightest emitter and pushes its light to the rest, then lets the newly lit patches shoot in turn. The first pass already looks plausible, and each later pass only refines the dimmer, indirect light.",
        invariants: [
            "Radiosity never decreases and starts at the emittance.",
            "The unshot energy of a patch equals its radiosity minus what it has already shot.",
            "Every transfer moves delta · F[i][j] · rho[j] from patch i into patch j.",
            "The fixed point satisfies B = E + rho ⊙ (F^T B).",
        ],
        correctness:
            "Summing the transfers, the total energy that patch j ever receives is rho_j times the sum over i of the total energy shot by i times F[i][j]. At convergence every patch has shot all of its radiosity, so the totals shot are exactly B_i and the equation becomes B_j = E_j + rho_j · sum_i B_i F[i][j], the radiosity equilibrium. Because rho_j < 1 and the form-factor rows sum to at most one, the update is a contraction toward that fixed point, and greedy shooting only reorders the work, never the limit.",
        complexityRationale:
            "Each pass scans N patches to find the maximum and N to distribute the energy, so a pass is O(N) and P passes are O(P·N). The dense form-factor matrix is the only large object, at O(N^2) space.",
        uses: [
            "Global illumination in architectural and product rendering",
            "Lightmap baking for real-time engines",
            "Heat transfer and thermal analysis between surfaces",
            "Teaching view-independent light transport",
        ],
        references: [
            "C. M. Goral, K. E. Torrance, D. P. Greenberg, B. Battaile, Modeling the interaction of light between diffuse surfaces, SIGGRAPH 1984",
            "M. F. Cohen, S. E. Chen, J. R. Wallace, D. P. Greenberg, A progressive refinement approach to fast radiosity image generation, SIGGRAPH 1988",
            "J. R. Howell, R. Siegel, M. P. Menguc, Thermal Radiation Heat Transfer, on view factors",
        ],
        workedExample:
            "With one emitting patch of emittance 1, reflectance 0.5 everywhere, and equal form factors, the emitter first shoots its unit of energy. Each patch receives 0.5 · F of it, so the second brightest patch shoots next, and the total climbs toward the equilibrium B. Because each bounce multiplies the energy by at most 0.5, the unshot energy halves per pass and the tolerance is reached quickly.",
    },
};

export default module;
