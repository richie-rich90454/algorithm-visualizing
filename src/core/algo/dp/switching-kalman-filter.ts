/**
 * switching-kalman-filter.ts - Switching Kalman Filter (GPB mixture)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A switching Kalman filter tracks a continuous state with linear-Gaussian
 * dynamics while a discrete mode switches between several models. Exact
 * inference keeps a Gaussian mixture whose components remember their mode
 * history:
 *
 *   predict:  mean <- A[m] mean,       variance <- A[m]^2 variance + Q[m]
 *   update:   S <- H[m]^2 variance + R[m],  innovation <- y[t] - H[m] mean
 *             gain <- H[m] variance / S
 *             mean <- mean + gain innovation
 *             variance <- (1 - gain H[m]) variance
 *   branch:   weight <- weight * N(innovation; 0, S) * T[m][m2]
 *
 * After every step the weights are normalized, log(total) is added to the
 * log-likelihood, and the heaviest components are kept so the mixture stays
 * bounded. With no pruning the result is exact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * K^2 * C) with C retained components
 *   Space: O(T * C)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are time steps, columns are retained component slots.
 *   - The component being predicted or updated is YELLOW (comparing).
 *   - A new branch is PINK (highlight).
 *   - Discarded components turn RED (error); the final row is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With one mode the filter is an ordinary scalar Kalman filter.
 *   - Without pruning the mixture likelihood is exact.
 *   - Pruning keeps the highest-weight components and renormalizes them.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    observations?: number[];
    modes?: number;
    start?: number[];
    switchMatrix?: number[][];
    transition?: number[];
    processNoise?: number[];
    observation?: number[];
    measurementNoise?: number[];
    initialMean?: number;
    initialVariance?: number;
    maxComponents?: number;
}

interface Component {
    mode: number;
    weight: number;
    mean: number;
    variance: number;
}

/** Build the time-by-component display. */
function makeEntities(
    maxSlots: number,
    rows: (Component | null)[][],
    marks: Map<string, EntityState>,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let t = 0; t < rows.length; t += 1) {
        for (let slot = 0; slot < maxSlots; slot += 1) {
            const component = rows[t]?.[slot] ?? null;
            const id = `c-${t}-${slot}`;
            entities.push({
                id,
                type: "cell",
                label: component
                    ? `m${component.mode} u${component.mean.toFixed(2)} w${component.weight.toFixed(2)}`
                    : "-",
                value: component
                    ? {
                          mode: component.mode,
                          mean: component.mean,
                          variance: component.variance,
                          weight: component.weight,
                      }
                    : "-",
                state: marks.get(id) ?? (component ? "visited" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: t,
                    col: slot,
                    mode: component?.mode ?? -1,
                    weight: component?.weight ?? 0,
                },
            });
        }
    }
    return entities;
}

/** Pad a component list to the display width. */
function pad(components: Component[], maxSlots: number): (Component | null)[] {
    const row: (Component | null)[] = new Array(maxSlots).fill(null);
    components.slice(0, maxSlots).forEach((component, index) => {
        row[index] = { ...component };
    });
    return row;
}

/**
 * The switching Kalman filter generator.
 *
 * @param input `{ observations, modes, start, switchMatrix, transition, processNoise, observation, measurementNoise, initialMean, initialVariance, maxComponents }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const observations = (
        Array.isArray(task.observations) ? task.observations : [1.2, 2.8, 2.1, 3.9]
    ).slice(0, 20);
    const modes = Math.max(1, Math.min(4, Math.floor(Number(task.modes ?? 2)) || 2));
    const start = task.start ?? [0.6, 0.4];
    const switchMatrix = task.switchMatrix ?? [
        [0.9, 0.1],
        [0.2, 0.8],
    ];
    const transition = task.transition ?? [1, 0.95];
    const processNoise = task.processNoise ?? [0.1, 0.05];
    const observationModel = task.observation ?? [1, 1];
    const measurementNoise = task.measurementNoise ?? [0.2, 0.3];
    const initialMean = task.initialMean ?? 0;
    const initialVariance = Math.max(0, task.initialVariance ?? 1);
    const maxComponents = Math.max(
        1,
        Math.min(256, Math.floor(Number(task.maxComponents ?? 4)) || 4),
    );

    const steps = observations.length;
    const rows: (Component | null)[][] = Array.from({ length: steps + 1 }, () =>
        new Array<Component | null>(maxComponents).fill(null),
    );

    let components: Component[] = Array.from({ length: modes }, (_, mode) => ({
        mode,
        weight: start[mode] ?? 1 / Math.max(1, modes),
        mean: initialMean,
        variance: initialVariance,
    }));
    rows[0] = pad(components, maxComponents);

    let step = 0;
    const frame = (
        codeLine: number,
        description: string,
        marks: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(maxComponents, rows, marks),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid",
        meta: { time: steps, modes, components: components.length, ...meta },
    });

    yield frame(0, `Switching Kalman filter over ${steps} observations and ${modes} modes.`);
    yield frame(
        1,
        "Each component carries a mode, a weight, and a Gaussian (mean, variance) over the continuous state.",
    );

    let logLikelihood = 0;
    let failed = false;
    for (let t = 0; t < steps; t += 1) {
        const y = observations[t] ?? 0;
        const next: Component[] = [];

        for (let slot = 0; slot < components.length; slot += 1) {
            const component = components[slot] as Component;
            const m = component.mode;
            const a = transition[m] ?? 1;
            const q = processNoise[m] ?? 0;
            const h = observationModel[m] ?? 1;
            const r = measurementNoise[m] ?? 1;

            const mean = a * component.mean;
            const variance = Math.max(0, a * a * component.variance + Math.max(0, q));
            yield frame(
                2,
                `t=${t}: predict component ${slot} (mode ${m}) to mean ${mean.toFixed(3)} and variance ${variance.toFixed(3)}.`,
                new Map([[`c-${t}-${slot}`, "comparing"]]),
                { t, slot, mode: m },
            );

            const s = Math.max(1e-12, h * h * variance + Math.max(0, r));
            const innovation = y - h * mean;
            yield frame(
                3,
                `t=${t}: innovation ${innovation.toFixed(3)} with S = ${s.toFixed(3)} for mode ${m}.`,
                new Map([[`c-${t}-${slot}`, "comparing"]]),
                { t, slot, innovation, s },
            );

            const gain = (h * variance) / s;
            const meanUpdated = mean + gain * innovation;
            const varianceUpdated = (1 - gain * h) * variance;
            const likelihood =
                Math.exp((-0.5 * innovation * innovation) / s) / Math.sqrt(2 * Math.PI * s);
            yield frame(
                4,
                `t=${t}: gain ${gain.toFixed(3)} gives mean ${meanUpdated.toFixed(3)} and variance ${varianceUpdated.toFixed(3)}.`,
                new Map([[`c-${t}-${slot}`, "comparing"]]),
                { t, slot, gain, mean: meanUpdated, variance: varianceUpdated },
            );

            for (let nextMode = 0; nextMode < modes; nextMode += 1) {
                const weight = component.weight * likelihood * (switchMatrix[m]?.[nextMode] ?? 0);
                next.push({ mode: nextMode, weight, mean: meanUpdated, variance: varianceUpdated });
                rows[t + 1] = pad(next, maxComponents);
                yield frame(
                    5,
                    `t=${t}: branch from mode ${m} to mode ${nextMode} with weight ${weight.toExponential(3)}.`,
                    new Map([[`c-${t + 1}-${next.length - 1}`, "highlight"]]),
                    { t, from: m, to: nextMode, weight },
                );
            }
        }

        const total = next.reduce((sum, component) => sum + component.weight, 0);
        if (total <= 0 || !Number.isFinite(total)) {
            failed = true;
            yield frame(
                6,
                `t=${t}: every component has zero weight, so the observation is impossible under the model.`,
                new Map(),
                { t, total: 0 },
            );
            break;
        }
        logLikelihood += Math.log(total);
        for (const component of next) {
            component.weight /= total;
        }

        const beforePrune = next.length;
        let kept = next;
        if (next.length > maxComponents) {
            kept = [...next].sort((x, y) => y.weight - x.weight).slice(0, maxComponents);
            const mass = kept.reduce((sum, component) => sum + component.weight, 0);
            for (const component of kept) {
                component.weight /= mass;
            }
        }
        components = kept;
        rows[t + 1] = pad(components, maxComponents);
        const pruned = beforePrune - components.length;
        yield frame(
            6,
            `t=${t}: normalized ${beforePrune} components (log total ${Math.log(total).toFixed(3)}) and kept ${components.length}${pruned > 0 ? `, pruning ${pruned}` : ""}.`,
            new Map(
                Array.from({ length: maxComponents }, (_, slot): [string, EntityState] => [
                    `c-${t + 1}-${slot}`,
                    slot < components.length ? "visited" : "unvisited",
                ]),
            ),
            { t, logLikelihood, kept: components.length, pruned },
        );
    }

    yield frame(
        7,
        failed
            ? "Answer: the observation sequence has zero likelihood under this model."
            : `Answer: log-likelihood ${logLikelihood.toFixed(6)} for the observation sequence.`,
        new Map(
            Array.from({ length: maxComponents }, (_, slot): [string, EntityState] => [
                `c-${steps}-${slot}`,
                slot < components.length ? "sorted" : "unvisited",
            ]),
        ),
        { logLikelihood, components: components.length },
    );
}

const module: AlgorithmModule = {
    id: "switching-kalman-filter",
    name: "Switching Kalman Filter",
    category: "dynamic-programming",
    complexity: { time: "O(T·K²·C)", space: "O(T·C)" },
    defaultInput: {
        observations: [1.2, 2.8, 2.1, 3.9],
        modes: 2,
        start: [0.6, 0.4],
        switchMatrix: [
            [0.9, 0.1],
            [0.2, 0.8],
        ],
        transition: [1, 0.95],
        processNoise: [0.1, 0.05],
        observation: [1, 1],
        measurementNoise: [0.2, 0.3],
        initialMean: 0,
        initialVariance: 1,
        maxComponents: 4,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up one Gaussian component per mode with weight pi[m], mean mu0, and variance P0",
        "at time t each component carries a mode, a weight, and a Gaussian over the continuous state",
        "predict: mean <- A[m] mean and variance <- A[m]^2 variance + Q[m]",
        "update with observation y[t]: innovation <- y[t] - H[m] mean and S <- H[m]^2 variance + R[m]",
        "gain <- H[m] variance / S; mean <- mean + gain * innovation and variance <- (1 - gain H[m]) variance",
        "multiply the weight by the Gaussian likelihood and branch into every next mode m2 with factor T[m][m2]",
        "normalize the component weights, add log(total) to the log-likelihood, and keep the heaviest components",
        "answer <- accumulated log-likelihood of the observation sequence",
    ],
    education: {
        intuition:
            "A Kalman filter is optimal when the model is fixed, but real systems switch between behaviors: a robot may be stuck, sliding, or driving. A switching Kalman filter keeps one Gaussian for every plausible mode history and weights them by how well they explain the data. Each component predicts and corrects itself like an ordinary Kalman filter, then spawns a copy in every possible next mode. The mixture grows quickly, so practical versions merge or prune the least likely components.",
        invariants: [
            "Each component's weight is its posterior probability up to the normalization constant.",
            "A component's Gaussian is the exact posterior for the mode history it represents before pruning.",
            "The sum of weights is one after normalization.",
            "log-likelihood accumulates the log of each normalization constant.",
        ],
        correctness:
            "Conditioned on a mode history the model is linear and Gaussian, so the Kalman recursion gives the exact posterior and predictive likelihood for that history. The mixture weight of a history is its prior probability times the product of its predictive likelihoods. Branching at every step enumerates every history, and normalizing divides by the total evidence, so without pruning the sum of components is exactly the posterior and the accumulated log normalization is exactly the log-likelihood. Pruning only removes low-weight components, so it trades exactness for a bounded cost.",
        complexityRationale:
            "At each of T steps every retained component predicts, updates, and branches into K modes. With C components the work is O(T*K*C) for the branches and O(T*K^2*C) when the branching products are counted per mode pair. The mixture holds at most C components per step and the rendered history stores T rows of C slots.",
        uses: [
            "Maneuver tracking with multiple motion models",
            "Fault detection and mode estimation in control systems",
            "Econometric regime switching",
            "Target tracking with intermittent sensor dropout",
        ],
        references: [
            "Kalman, R. E., 'A New Approach to Linear Filtering and Prediction Problems', Journal of Basic Engineering 82(1), 1960",
            "Bar-Shalom, Y., Li, X.-R., and Kirubarajan, T., Estimation with Applications to Tracking and Navigation, Wiley, 2001",
            "Murphy, K. P., 'Switching Kalman Filters', Technical Report, UC Berkeley, 1998",
        ],
        workedExample:
            "With two modes, four observations, and at most four components, the first step starts from two Gaussians. Each predicts with its own A and Q, updates with its own H and R, and branches into both modes, giving four weighted Gaussians. Normalization divides by their total and the log of that total is the first log-likelihood increment. Later steps repeat the same predict, update, branch, and prune cycle.",
    },
};

export default module;
