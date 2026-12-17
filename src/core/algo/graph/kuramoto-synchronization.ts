/**
 * kuramoto-synchronization.ts - Kuramoto Phase Synchronization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * N phase oscillators sit on a graph and pull on one another's phases. Each
 * oscillator advances at its natural frequency plus a coupling term
 * (K/N) * sum sin(theta_j - theta_i) over the others. When coupling beats the
 * spread of natural frequencies the phases lock and the order parameter
 * r = |mean of e^(i theta)| climbs toward one; below the critical coupling the
 * phases drift apart and r stays small. This module integrates the mean-field
 * dynamics with explicit Euler steps on the complete graph.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S * N^2) for S steps over N oscillators
 *   Space: O(N^2) for the pair edges and O(N) for phases
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Oscillators are BLUE (active) and edges brighten when the pair pulls
 *     strongly.
 *   - The final locked configuration is GREEN (sorted).
 *   - meta reports phases, the mean phase, and the order parameter r.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface KuramotoInput {
    oscillators?: number;
    coupling?: number;
    steps?: number;
    dt?: number;
    frequencySpread?: number;
    seed?: number;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

const TAU = 2 * Math.PI;
const normalize = (angle: number): number => ((angle % TAU) + TAU) % TAU;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as KuramotoInput | null) ?? {};
    const n = Math.max(3, Math.min(10, Math.floor(Number(task.oscillators ?? 6)) || 6));
    const coupling = Math.max(0, Math.min(10, Number(task.coupling ?? 1.5)));
    const steps = Math.max(1, Math.min(80, Math.floor(Number(task.steps ?? 25)) || 25));
    const dt = Math.max(0.001, Math.min(0.5, Number(task.dt ?? 0.1)));
    const spread = Math.max(0, Math.min(3, Number(task.frequencySpread ?? 0.5)));
    const seed = Math.floor(Number(task.seed ?? 1)) || 1;
    const rng = makeRng(seed);
    const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
    const nodes = makeGraphNodes(labels);

    // Box-Muller from the seeded uniform generator.
    const normal = (): number => {
        const u = Math.max(rng(), 1e-12);
        const v = rng();
        return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
    };
    const frequencies = Array.from({ length: n }, () => spread * normal());
    let phases = Array.from({ length: n }, () => normalize(rng() * TAU));

    const pairEdges: Array<[number, number]> = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            pairEdges.push([i, j]);
        }
    }

    const orderParameter = (values: number[]): { r: number; psi: number } => {
        let x = 0;
        let y = 0;
        for (const value of values) {
            x += Math.cos(value);
            y += Math.sin(value);
        }
        x /= values.length;
        y /= values.length;
        return { r: Math.hypot(x, y), psi: normalize(Math.atan2(y, x)) };
    };

    let step = 0;
    const frame = (
        description: string,
        line: number,
        values: number[],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const { r, psi } = orderParameter(values);
        const entities = nodes.map((node, i) => ({
            ...node,
            label: `${labels[i]} = ${(values[i] as number).toFixed(3)}`,
            state: (line === 5 ? "sorted" : "active") as EntityState,
            metadata: {
                ...node.metadata,
                phase: values[i] as number,
                frequency: frequencies[i] as number,
            },
        }));
        const edges = pairEdges.map(([i, j]) => {
            const delta = (values[j] as number) - (values[i] as number);
            const pull = Math.abs(Math.sin(delta));
            return {
                id: `edge-${labels[i]}-${labels[j]}`,
                sourceId: `node-${labels[i]}`,
                targetId: `node-${labels[j]}`,
                label: "",
                state: (pull > 0.5 ? "active" : "idle") as EntityState,
                directed: false,
            };
        });
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                phases: Object.fromEntries(
                    labels.map((label, i) => [label, values[i] as number]),
                ) as MetaValue,
                frequencies: Object.fromEntries(
                    labels.map((label, i) => [label, frequencies[i] as number]),
                ) as MetaValue,
                orderParameter: r,
                meanPhase: psi,
                synchronized: r > 0.99,
                ...extra,
            },
        };
    };

    yield frame(
        `Place ${n} oscillators with coupling K = ${coupling}, spread ${spread}, and step dt = ${dt}.`,
        0,
        phases,
    );
    step += 1;

    yield frame(`Repeat ${steps} Euler step(s) of the Kuramoto dynamics.`, 1, phases);
    step += 1;

    for (let t = 0; t < steps; t += 1) {
        const sums = phases.map((_, i) =>
            phases.reduce(
                (sum, other, j) => (i === j ? sum : sum + Math.sin(other - (phases[i] as number))),
                0,
            ),
        );
        yield frame(`Step ${t + 1}: sum the sine pulls on each oscillator.`, 2, phases, {
            couplingSums: sums,
        });
        step += 1;

        phases = phases.map((value, i) =>
            normalize(
                value + dt * ((frequencies[i] as number) + (coupling / n) * (sums[i] as number)),
            ),
        );
        yield frame("Advance every phase simultaneously by dt times its total rate.", 3, phases);
        step += 1;

        const { r } = orderParameter(phases);
        yield frame(`Measure the order parameter r = ${r.toFixed(4)}.`, 4, phases, { r });
        step += 1;
    }

    const { r, psi } = orderParameter(phases);
    yield frame(
        `Done: r = ${r.toFixed(4)} with mean phase ${psi.toFixed(4)} after ${steps} step(s).`,
        5,
        phases,
        { r },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Each oscillator wants to keep its own rhythm but is nudged toward its neighbors' phases. When the pull is strong relative to how different the natural rhythms are, the crowd locks together; when it is weak, the phases smear around the circle. The order parameter measures how tightly they bunch: one means perfect agreement, zero means uniform spread.",
        invariants: [
            "Phases stay on the circle because they are reduced modulo 2 pi.",
            "With identical frequencies the mean phase rotates uniformly and r never decreases in the continuous flow.",
            "The order parameter always lies between zero and one.",
        ],
        correctness:
            "Writing the mean field as r e^(i psi), the coupling sum on oscillator i equals N r sin(psi - theta_i), so each oscillator is pulled toward the mean phase with strength proportional to r. This makes r a Lyapunov function for identical frequencies: differentiating the potential -K N r^2 / 2 gives a nonpositive rate. The Euler update is a first-order approximation whose error shrinks with dt.",
        complexityRationale:
            "Each step computes N coupling sums of N terms, O(N^2), for O(S * N^2) total. The phase and frequency arrays are O(N), while the drawn pair edges are O(N^2).",
        uses: [
            "Modeling synchronization of fireflies, neurons, and power-grid generators",
            "Studying the onset of collective behavior in coupled oscillators",
            "Teaching phase reduction and order parameters",
        ],
        references: [
            "Kuramoto, Chemical Oscillations, Waves, and Turbulence, 1984",
            "Strogatz, Sync, 2003",
            "Acebron et al., The Kuramoto model: a simple paradigm for synchronization phenomena, 2005",
        ],
        workedExample:
            "With two oscillators at phases 0 and pi and identical frequencies, the sine pull is zero at first because sin(pi) = 0, but any small perturbation makes the trailing phase move toward the leader; the order parameter is zero at the antipodal configuration and one when they coincide. With six oscillators spread evenly around the circle, r is zero; as coupling locks them, r rises toward one.",
    },
    id: "kuramoto-synchronization",
    name: "Kuramoto Synchronization",
    category: "graph",
    complexity: { time: "O(S * N^2)", space: "O(N^2)" },
    defaultInput: {
        oscillators: 6,
        coupling: 1.5,
        steps: 25,
        dt: 0.1,
        frequencySpread: 0.5,
        seed: 1,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "place N oscillators with phases and natural frequencies",
        "repeat for the requested number of steps",
        "for each oscillator, sum sin(phase difference) over all others",
        "advance every phase by dt times (frequency + K/N times the sum)",
        "measure the order parameter r, the length of the mean phase vector",
        "done: report the final phases and order parameter",
    ],
};

export default module;
