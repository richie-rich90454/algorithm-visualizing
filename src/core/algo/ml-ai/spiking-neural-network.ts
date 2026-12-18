/**
 * spiking-neural-network.ts - Leaky Integrate-and-Fire Neurons
 *
 * A leaky integrate-and-fire neuron keeps a membrane potential that decays
 * toward rest and accumulates input current. When the potential reaches a
 * threshold the neuron emits a spike and the potential is reset by subtracting
 * the threshold. This module simulates a small layer over several time steps
 * and reports the membrane traces and spike trains.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

/** Deterministic mulberry32 generator so every replay is identical. */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export interface LifTrace {
    potentials: number[][];
    spikes: number[][];
    counts: number[];
}

/** Simulate leaky integrate-and-fire neurons over a matrix of input currents. */
export function lifSimulate(currents: number[][], beta: number, threshold: number): LifTrace {
    const neurons = currents[0]?.length ?? 0;
    const v = Array.from({ length: neurons }, () => 0);
    const counts = Array.from({ length: neurons }, () => 0);
    const potentials: number[][] = [];
    const spikes: number[][] = [];
    for (const row of currents) {
        const spiked: number[] = [];
        for (let j = 0; j < neurons; j += 1) {
            let potential = beta * (v[j] ?? 0) + (row[j] ?? 0);
            let fired = 0;
            if (potential >= threshold) {
                potential -= threshold;
                fired = 1;
                counts[j] = (counts[j] ?? 0) + 1;
            }
            v[j] = potential;
            spiked.push(fired);
        }
        potentials.push([...v]);
        spikes.push(spiked);
    }
    return { potentials, spikes, counts };
}

function makeBars(potentials: number[], counts: number[], active: number[]): VisualEntity[] {
    return potentials.map((value, index) => ({
        id: `neuron-${index}`,
        type: "bar" as const,
        label: `n${index} v=${value.toFixed(3)} s=${counts[index] ?? 0}`,
        value,
        state: (active[index] ?? 0) > 0 ? ("highlight" as const) : ("idle" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, potential: value, spikes: counts[index] ?? 0 },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            currents?: number[][];
            beta?: number;
            threshold?: number;
            neurons?: number;
            steps?: number;
            seed?: number;
        } | null) ?? {};
    const beta = typeof task.beta === "number" && task.beta > 0 && task.beta < 1 ? task.beta : 0.8;
    const threshold = typeof task.threshold === "number" && task.threshold > 0 ? task.threshold : 1;
    let neurons =
        typeof task.neurons === "number" ? Math.min(64, Math.max(1, Math.floor(task.neurons))) : 3;
    const steps =
        typeof task.steps === "number" ? Math.min(500, Math.max(1, Math.floor(task.steps))) : 6;
    const seed = typeof task.seed === "number" ? task.seed : 12345;

    let currents: number[][];
    if (Array.isArray(task.currents) && task.currents.length > 0) {
        currents = task.currents;
    } else {
        const random = mulberry32(seed);
        currents = Array.from({ length: steps }, () =>
            Array.from({ length: neurons }, () => random() * 1.5),
        );
    }

    const trace = lifSimulate(currents, beta, threshold);
    neurons = currents[0]?.length ?? neurons;
    const metaBase = { beta, threshold, currents, spikes: trace.spikes, counts: trace.counts };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(
            Array.from({ length: neurons }, () => 0),
            trace.counts,
            [],
        ),
        edges: [],
        description: `Initialize ${neurons} leaky integrate-and-fire neurons with zero potential and threshold ${threshold}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...metaBase, potentials: Array.from({ length: neurons }, () => 0) },
    };
    step += 1;

    for (let t = 0; t < currents.length; t += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(
                trace.potentials[t - 1] ?? Array.from({ length: neurons }, () => 0),
                trace.counts,
                [],
            ),
            edges: [],
            description: `Time step ${t}: process the next input currents.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { ...metaBase, time: t },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(
                trace.potentials[t - 1] ?? Array.from({ length: neurons }, () => 0),
                trace.counts,
                [],
            ),
            edges: [],
            description: `Inject the input current ${currents[t]?.map((c) => c.toFixed(2)).join(", ")}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { ...metaBase, time: t, injected: currents[t] },
        };
        step += 1;

        const spiked = trace.spikes[t] ?? [];
        yield {
            stepNumber: step,
            entities: makeBars(trace.potentials[t] ?? [], trace.counts, spiked),
            edges: [],
            description: `Leak and integrate: v = ${beta} v + I, giving ${(trace.potentials[t] ?? []).map((v) => v.toFixed(3)).join(", ")}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { ...metaBase, time: t, potentials: trace.potentials[t], fired: spiked },
        };
        step += 1;

        const firedCount = spiked.reduce((sum, value) => sum + value, 0);
        yield {
            stepNumber: step,
            entities: makeBars(trace.potentials[t] ?? [], trace.counts, spiked),
            edges: [],
            description:
                firedCount > 0
                    ? `Threshold crossed by ${spiked
                          .map((s, j) => (s ? `n${j}` : null))
                          .filter(Boolean)
                          .join(", ")}; subtract the threshold from each potential.`
                    : "No potential reached the threshold, so nothing is reset.",
            codeLineNumber: 4,
            layout: "array",
            meta: { ...metaBase, time: t, fired: spiked },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(trace.potentials[t] ?? [], trace.counts, []),
            edges: [],
            description: `Spike counters are now ${trace.counts.join(", ")}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { ...metaBase, time: t, counts: trace.counts },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(trace.potentials[trace.potentials.length - 1] ?? [], trace.counts, []),
        edges: [],
        description: `Done: spike trains ${trace.spikes.map((row) => `[${row.join("")}]`).join(" ")} with totals ${trace.counts.join(", ")}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...metaBase, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Real neurons accumulate incoming signals and fire only when a threshold is reached. The leaky integrate-and-fire model keeps that idea minimal: a membrane potential decays between steps, adds the input current, and when it crosses a threshold it emits a spike and resets. The decay is the leak, the addition is the integration, and the threshold crossing is the fire.",
        invariants: [
            "The spike count of each neuron is nondecreasing over time.",
            "On a step with a spike, the new potential equals the old potential minus the threshold.",
            "On a step without a spike, the new potential is below the threshold.",
        ],
        correctness:
            "Each step applies the recurrence v_{t+1} = beta v_t + I_t, then a single threshold test. If v >= theta the algorithm records a spike, subtracts theta, and increments the counter. These are exactly the defining equations of the leaky integrate-and-fire model, so the simulated trace matches a direct implementation operation for operation.",
        complexityRationale:
            "Each of T time steps touches N neurons with a constant number of arithmetic operations, so the time is O(T N). The stored current matrix and trace each take O(T N) space.",
        uses: [
            "Neuromorphic hardware and spiking neural network simulation",
            "Event-driven vision and audio processing",
            "Low-power models of biological neural circuits",
        ],
        references: [
            "Burkitt, A Review of the Integrate-and-fire Neuron Model, Biological Cybernetics, 2006",
            "Gerstner et al., Neuronal Dynamics, Cambridge University Press, 2014",
        ],
        workedExample:
            "With beta = 0.8, threshold 1, and inputs 1.2 then 0.3, the first step gives v = 1.2, which spikes and resets to 0.2. The second step gives v = 0.8 * 0.2 + 0.3 = 0.46, which stays below threshold, so one spike is counted in total.",
    },
    id: "spiking-neural-network",
    name: "Leaky Integrate-and-Fire",
    category: "ml-ai",
    complexity: { time: "O(T N)", space: "O(T N)" },
    defaultInput: {
        currents: [
            [1.2, 1.1, 0.4],
            [0.3, 0.2, 1.3],
            [0.5, 0.9, 0.6],
            [1.1, 0.4, 0.2],
            [0.2, 0.8, 1.2],
            [0.6, 0.5, 0.5],
        ],
        beta: 0.8,
        threshold: 1,
        seed: 12345,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize membrane potentials v = 0 and spike counts s = 0",
        "for each time step t",
        "inject the input current I(t) into each neuron",
        "leak and integrate: v = beta * v + I(t)",
        "if v >= threshold then emit a spike and set v = v - threshold",
        "increment the spike counter for each neuron that fired",
        "done: report the spike trains and final potentials",
    ],
};

export default module;
