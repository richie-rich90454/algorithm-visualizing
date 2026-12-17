/**
 * coupling-from-the-past.ts - Perfect Sampling by Coupling From the Past
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Coupling from the past (CFP) produces an exact draw from the stationary
 * distribution of a Markov chain instead of an approximate one after a burn-in.
 * Start every possible state at a distant time in the past and run them forward
 * with shared random numbers. If all trajectories have merged into one state by
 * time zero, that state is an exact sample. Doubling the window until this
 * happens is the Propp-Wilson algorithm. The shared draws are what make the
 * trajectories coalesce rather than wander independently.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * states) per window, with O(log coalescence time) windows
 *   Space: O(states) for the trajectories
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per trajectory shows the state it currently occupies.
 *   - Chains that still disagree are highlighted; agreeing chains are green.
 *   - Metadata records the window depth, coalescence, and the final sample.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

/** Inverse-CDF step of one row, using the same uniform for every chain. */
function nextState(row: number[], uniform: number): number {
    let cumulative = 0;
    for (let index = 0; index < row.length; index += 1) {
        cumulative += Math.max(0, row[index] ?? 0);
        if (uniform < cumulative) {
            return index;
        }
    }
    return Math.max(0, row.length - 1);
}

function makeBars(chains: number[], coalesced: boolean): VisualEntity[] {
    return chains.map((state, index) => {
        const visualState: EntityState = coalesced
            ? "sorted"
            : index === 0
              ? "highlight"
              : "active";
        return {
            id: `chain-${index}`,
            type: "bar" as const,
            label: `chain ${index}: s${state}`,
            value: state,
            state: visualState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { chain: index, state },
        };
    });
}

/** Propp-Wilson coupling from the past with window doubling. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { transition?: number[][]; seed?: number; maxDepth?: number } | null) ?? {};
    const transition: number[][] = task.transition ?? [
        [0.9, 0.1],
        [0.1, 0.9],
    ];
    const stateCount = Math.max(1, transition.length);
    const seed = Math.floor(task.seed ?? 3);
    const maxDepth = Math.max(1, Math.min(1024, Math.floor(task.maxDepth ?? 64)));
    const random = mulberry32(seed);
    const allStates = Array.from({ length: stateCount }, (_unused, index) => index);

    let chains = [...allStates];
    let depth = 1;
    let draws: number[] = [];
    let steps = 0;
    let coalesced = false;
    let stepNumber = 0;

    yield {
        stepNumber: stepNumber++,
        entities: makeBars(chains, false),
        edges: [],
        description: `Coupling from the past on ${stateCount} states with seed ${seed} and a maximum window of ${maxDepth}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { stateCount, seed, maxDepth },
    };

    while (depth <= maxDepth) {
        // Nested windows: keep the draws already used for the last depth steps and
        // prepend fresh ones, so every window is an extension of the previous map.
        draws = [...Array.from({ length: depth - draws.length }, () => random()), ...draws];
        yield {
            stepNumber: stepNumber++,
            entities: makeBars(chains, false),
            edges: [],
            description: `Window length ${depth}: restarting every trajectory ${depth} step(s) in the past.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { depth },
        };

        chains = [...allStates];
        yield {
            stepNumber: stepNumber++,
            entities: makeBars(chains, false),
            edges: [],
            description: `Placed all ${stateCount} possible states at the start of the window.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { depth, chains: [...chains] },
        };

        for (let t = 0; t < depth; t += 1) {
            const uniform = draws[t] ?? 0;
            chains = chains.map((state) => nextState(transition[state] ?? [], uniform));
            steps += 1;
            yield {
                stepNumber: stepNumber++,
                entities: makeBars(chains, false),
                edges: [],
                description: `Step ${t + 1} of ${depth} with shared draw ${uniform.toFixed(4)}: [${chains.join(", ")}].`,
                codeLineNumber: 3,
                layout: "array",
                meta: {
                    depth,
                    offset: t + 1,
                    uniform: Number(uniform.toFixed(6)),
                    chains: [...chains],
                },
            };
        }

        coalesced = chains.every((state) => state === chains[0]);
        yield {
            stepNumber: stepNumber++,
            entities: makeBars(chains, coalesced),
            edges: [],
            description: coalesced
                ? `All trajectories agree on state ${chains[0]}: the sample is exact.`
                : `Trajectories still disagree: [${chains.join(", ")}].`,
            codeLineNumber: 4,
            layout: "array",
            meta: { depth, coalesced, chains: [...chains] },
        };

        if (coalesced) {
            break;
        }

        yield {
            stepNumber: stepNumber++,
            entities: makeBars(chains, false),
            edges: [],
            description: `No coalescence yet; doubling the window from ${depth} to ${depth * 2}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { depth, nextDepth: depth * 2 },
        };
        depth *= 2;
    }

    const sample = chains[0] ?? 0;
    yield {
        stepNumber: stepNumber++,
        entities: makeBars(chains, coalesced),
        edges: [],
        description: coalesced
            ? `Output state ${sample} as an exact draw from the stationary distribution.`
            : `Output state ${sample} after the window cap; coalescence was not reached.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { sample, exact: coalesced, depth, steps },
    };

    yield {
        stepNumber,
        entities: makeBars(chains, coalesced),
        edges: [],
        description: `Done: sample ${sample}, exact ${coalesced}, ${steps} chain steps over a window of ${depth}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { sample, exact: coalesced, depth, steps },
    };
}

/** The coupling from the past module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Run the chain from so far in the past that whatever happened before no longer matters, and let every possible starting state evolve under the same coin flips. If they all end in the same state, the past has been forgotten and the result is a perfect draw from the stationary distribution. If they have not merged, look further back.",
        invariants: [
            "Every trajectory in a window uses the same random draw at each step.",
            "Starting states cover every state of the chain.",
            "A reported exact sample means all trajectories agree at time zero.",
        ],
        correctness:
            "For a monotone coupling the set of reachable states at time zero is an interval that only shrinks as the window grows. Once it is a single state, the result does not depend on anything before the window, so it has exactly the stationary distribution. Propp and Wilson proved that this coalescence happens almost surely for finite irreducible aperiodic chains, and doubling the window preserves the argument because each window is a fresh valid coupling.",
        complexityRationale:
            "Each window of length L runs every chain for L steps, costing O(L * states). Windows double, so the total is dominated by the last one and is proportional to the coalescence time, which is O(log of the mixing tolerance) in expectation for rapidly mixing chains. Only the current state of each chain is kept.",
        uses: [
            "Exact sampling for Bayesian posterior simulators",
            "Validating approximate MCMC output against a perfect sample",
            "Sampling from spatial and queueing models with monotone dynamics",
        ],
        references: [
            "Propp and Wilson, Exact Sampling with Coupled Markov Chains, 1996",
            "Huber, Perfect Sampling Using Bounding Chains, 2004",
        ],
        workedExample:
            "For the two-state chain with stay probability 0.9, a shared draw below 0.1 sends both chains to state 0 and a draw above 0.9 sends both to state 1. A window of length one coalesces only when such a draw appears; otherwise the window doubles until one does. The surviving state is exactly uniform in the long run, matching the stationary vector (0.5, 0.5).",
    },
    id: "coupling-from-the-past",
    name: "Coupling From the Past (Perfect Sampling)",
    category: "statistics-probability",
    complexity: { time: "O(steps * states)", space: "O(states)" },
    defaultInput: {
        transition: [
            [0.9, 0.1],
            [0.1, 0.9],
        ],
        seed: 3,
        maxDepth: 64,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the transition kernel and a seed",
        "start with a window of length one",
        "place every possible state at the start of the window",
        "move all states forward one step with a shared random draw",
        "check whether all trajectories have coalesced",
        "if they have not, double the window and repeat",
        "output the single surviving state as an exact sample",
        "done: report the sample and the number of steps",
    ],
};

export default module;
