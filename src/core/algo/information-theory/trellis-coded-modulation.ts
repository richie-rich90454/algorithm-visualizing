/**
 * trellis-coded-modulation.ts - Trellis-Coded Modulation with Viterbi Decoding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Trellis-coded modulation (TCM) combines error correction with the signal
 * constellation instead of adding redundant bits after modulation. Two input
 * bits per step enter a four-state convolutional encoder; two coded bits and
 * one uncoded bit select one of eight phase-shift-keying (8-PSK) points whose
 * labeling follows Ungerboeck set partitioning:
 *
 *   point index = 4 b1 + 2 c1 + c0
 *
 * The lowest bit c0 splits the circle into even and odd points, c1 splits each
 * half into opposite pairs, and the uncoded b1 chooses within the pair. The
 * decoder runs Viterbi over the four encoder states with squared Euclidean
 * branch metrics, so it finds the most likely input sequence for the received
 * symbols. Because the subsets are spaced farther apart at every level, the
 * decoder rarely confuses points that the code itself keeps far apart.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * S * 4) for T steps and S = 4 states
 *   Space: O(T * S) for the survivor metrics
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid row s is the path metric of encoder state s, column t is step t.
 *   - The current column is YELLOW (comparing); settled columns are GREEN.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    bits?: number[];
    noise: number;
    seed?: number;
}

const DEFAULTS = {
    bits: [1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1],
    noise: 0.4,
    seed: 5,
};

const STATES = 4;

function normalize(input: unknown): { bits: number[]; noise: number; seed: number } {
    const task = (input as Partial<Task> | null) ?? {};
    const raw = Array.isArray(task.bits) ? task.bits : DEFAULTS.bits;
    const bits = raw
        .map(Number)
        .filter((bit) => bit === 0 || bit === 1)
        .slice(0, 40);
    const even = bits.length - (bits.length % 2);
    return {
        bits: even >= 2 ? bits.slice(0, even) : [...DEFAULTS.bits],
        noise: Number.isFinite(task.noise) ? Math.max(0, Math.min(2, Number(task.noise))) : DEFAULTS.noise,
        seed: Number.isFinite(task.seed) ? Math.floor(Number(task.seed)) : DEFAULTS.seed,
    };
}

/** 8-PSK point for a set-partition index 0..7. */
export function psk8(index: number): [number, number] {
    const angle = (index * Math.PI) / 4;
    return [Math.cos(angle), Math.sin(angle)];
}

/** Encoder outputs and next state for input bits (b0, b1) at a state. */
export function encodeStep(
    state: number,
    b0: number,
    b1: number,
): { nextState: number; c0: number; c1: number; index: number } {
    const s0 = state & 1;
    const s1 = (state >> 1) & 1;
    const c0 = b0 ^ s1;
    const c1 = b0 ^ s0 ^ s1;
    const nextState = (s0 << 1) | b0;
    return { nextState, c0, c1, index: 4 * b1 + 2 * c1 + c0 };
}

const round = (value: number): number => Number(value.toFixed(9));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { bits, noise, seed } = normalize(input);
    const steps = bits.length / 2;

    let rng = seed >>> 0;
    const nextUniform = (): number => {
        rng = (Math.imul(1664525, rng) + 1013904223) >>> 0;
        return (rng + 0.5) / 4294967296;
    };
    let spare: number | null = null;
    const nextNormal = (): number => {
        if (spare !== null) {
            const value = spare;
            spare = null;
            return value;
        }
        const u1 = Math.max(1e-12, nextUniform());
        const u2 = nextUniform();
        const radius = Math.sqrt(-2 * Math.log(u1));
        spare = radius * Math.sin(2 * Math.PI * u2);
        return radius * Math.cos(2 * Math.PI * u2);
    };

    const symbols: Array<[number, number]> = [];
    const received: Array<[number, number]> = [];
    const inputPairs: Array<[number, number]> = [];
    for (let t = 0; t < steps; t += 1) {
        inputPairs.push([bits[2 * t] as number, bits[2 * t + 1] as number]);
    }

    // Encode the input first so the frames can reveal the transmitted symbols.
    let state = 0;
    const encoded: Array<{ state: number; nextState: number; c0: number; c1: number; index: number; pair: [number, number] }> = [];
    for (const pair of inputPairs) {
        const encodedStep = encodeStep(state, pair[0], pair[1]);
        encoded.push({ state, ...encodedStep, pair });
        symbols.push(psk8(encodedStep.index));
        state = encodedStep.nextState;
    }

    const metricColumns: number[][] = [Array.from({ length: STATES }, (_, s) => (s === 0 ? 0 : -1))];
    const backPointers: Array<Array<{ prev: number; bits: [number, number] } | null>> = [];
    let metrics: number[] = [0, Infinity, Infinity, Infinity];
    let decoded: number[] = [];
    let finalMetric = Infinity;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let s = 0; s < STATES; s += 1) {
            for (let t = 0; t < metricColumns.length; t += 1) {
                const metric = metricColumns[t]?.[s] ?? -1;
                const last = t === metricColumns.length - 1;
                const entityState: EntityState = last ? "comparing" : "sorted";
                entities.push({
                    id: `state-${s}-${t}`,
                    type: "cell",
                    label: metric < 0 ? "inf" : metric.toFixed(2),
                    value: metric < 0 ? 0 : metric,
                    state: entityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: s, col: t },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                bits,
                inputPairs: inputPairs.map((pair) => pair.join("")),
                symbols: symbols.map((point) => point.map(round)),
                received: received.map((point) => point.map(round)),
                metricHistory: metricColumns.map((column) => column.slice()),
                decoded,
                finalMetric: Number.isFinite(finalMetric) ? round(finalMetric) : -1,
                noise,
                seed,
                ...extra,
            },
        };
    };

    yield frame(`Input: ${steps} bit pair(s) mapped to 8-PSK over a noise level of ${noise}.`, 0);
    yield frame("Initialize the state metrics: zero at state 0 and infinity elsewhere.", 1);

    for (let t = 0; t < steps; t += 1) {
        const item = encoded[t] as (typeof encoded)[number];
        yield frame(
            `Step ${t}: state ${item.state} with input (${item.pair.join(",")}) gives coded bits c0 = ${item.c0}, c1 = ${item.c1}.`,
            2,
        );
        const point = psk8(item.index);
        yield frame(
            `Set-partition index 4*${item.pair[1]} + 2*${item.c1} + ${item.c0} = ${item.index} selects 8-PSK point (${point[0].toFixed(3)}, ${point[1].toFixed(3)}).`,
            3,
        );
        const noisy: [number, number] = [point[0] + noise * nextNormal(), point[1] + noise * nextNormal()];
        received.push(noisy);
        yield frame(
            `Transmit over the AWGN channel and receive (${noisy[0].toFixed(3)}, ${noisy[1].toFixed(3)}).`,
            4,
        );
    }

    for (let t = 0; t < steps; t += 1) {
        const observation = received[t] as [number, number];
        yield frame(`Decode step ${t}: examine every branch into the next states.`, 5);
        const nextMetrics = new Array<number>(STATES).fill(Infinity);
        const back = new Array<{ prev: number; bits: [number, number] } | null>(STATES).fill(null);
        let bestBranch = "";
        let bestCost = Infinity;
        for (let s = 0; s < STATES; s += 1) {
            if (!Number.isFinite(metrics[s] as number)) continue;
            for (let b0 = 0; b0 <= 1; b0 += 1) {
                for (let b1 = 0; b1 <= 1; b1 += 1) {
                    const { nextState, index } = encodeStep(s, b0, b1);
                    const point = psk8(index);
                    const cost =
                        (metrics[s] as number) +
                        (observation[0] - point[0]) ** 2 +
                        (observation[1] - point[1]) ** 2;
                    if (cost < (nextMetrics[nextState] as number)) {
                        nextMetrics[nextState] = cost;
                        back[nextState] = { prev: s, bits: [b0, b1] };
                        if (cost < bestCost) {
                            bestCost = cost;
                            bestBranch = `${s} -> ${nextState}`;
                        }
                    }
                }
            }
        }
        yield frame(
            `Branch metrics added; the cheapest extension so far is ${bestBranch} at ${bestCost.toFixed(4)}.`,
            6,
            { bestBranch, bestCost: round(bestCost) },
        );

        metrics = nextMetrics;
        backPointers.push(back);
        metricColumns.push(metrics.map((value) => (Number.isFinite(value) ? round(value) : -1)));
        yield frame(
            `Survivors: ${metrics.map((value, s) => `s${s}=${Number.isFinite(value) ? value.toFixed(3) : "inf"}`).join(", ")}.`,
            7,
        );
    }

    let best = 0;
    for (let s = 1; s < STATES; s += 1) {
        if ((metrics[s] as number) < (metrics[best] as number)) best = s;
    }
    finalMetric = metrics[best] as number;
    const path: number[] = [];
    let cursor = best;
    for (let t = steps - 1; t >= 0; t -= 1) {
        const entry = backPointers[t]?.[cursor];
        if (!entry) break;
        path.unshift(...entry.bits);
        cursor = entry.prev;
    }
    decoded = path;
    yield frame(`Trace back from the best final state ${best} to recover the input bits.`, 8);

    yield frame(
        `Done: decoded ${decoded.join("")} with surviving metric ${finalMetric.toFixed(4)} (input ${bits.join("")}).`,
        9,
        { matchesInput: decoded.join("") === bits.join("") },
    );
}

const module: AlgorithmModule = {
    id: "trellis-coded-modulation",
    name: "Trellis-Coded Modulation",
    category: "information-theory",
    complexity: { time: "O(T*S)", space: "O(T*S)" },
    defaultInput: { ...DEFAULTS },
    visualType: "grid",
    run,
    pseudocode: [
        "input: input bit pairs, 8-PSK constellation, noise sigma, seed",
        "for each pair, encode c0, c1 from the state and leave b1 uncoded",
        "select the 8-PSK point from the set-partition index 4 b1 + 2 c1 + c0",
        "transmit the symbol over an AWGN channel with seeded noise",
        "initialize state metrics: 0 at the zero state, infinity elsewhere",
        "for each received symbol",
        "   for each state and branch, add the squared Euclidean branch metric",
        "   keep the cheapest predecessor for every next state",
        "trace back the best final state to recover the bits",
        "done: report the decoded bits and the surviving metric",
    ],
    education: {
        intuition:
            "Ordinary error correction spends extra bits, and those bits take bandwidth. TCM instead expands the constellation: eight points carry the same two bits per symbol that four points would, and the extra spacing is used for redundancy. The encoder's state restricts which points may follow which, and set partitioning labels the constellation so that the points a code confuses least are the ones farthest apart. The decoder listens to the noisy symbol and finds the state path that explains it best.",
        invariants: [
            "The set-partition index uses the lowest bit for c0, the middle for c1, and the highest for b1.",
            "Each branch metric is a squared Euclidean distance and is never negative.",
            "The next state depends only on the previous state and b0, not on b1.",
            "Every surviving metric is the minimum over all input sequences reaching that state.",
        ],
        correctness:
            "The Viterbi recursion keeps, for each state and time, the minimum accumulated branch metric over every input sequence that ends there. That is a standard shortest-path dynamic program on the trellis: the best path to a next state extends some best path to a predecessor, so discarding non-best prefixes loses nothing. At the last step the minimum over states is therefore the global maximum-likelihood sequence for additive white Gaussian noise, because minimizing squared Euclidean distance is exactly maximizing the Gaussian likelihood. Traceback follows the recorded predecessors and returns that sequence.",
        complexityRationale:
            "Each of the T steps tries two input bits for each of four states, so the work is O(T * 4) branch evaluations with constant-size arithmetic. The survivor record holds one entry per state per step, giving O(T * S) space.",
        uses: [
            "Voice-band modems and early high-speed telephone lines",
            "Digital subscriber lines and wireless links with coded modulation",
            "Teaching the marriage of convolutional coding and constellation design",
        ],
        references: [
            "G. Ungerboeck, Channel Coding with Multilevel/Phase Signals, IEEE Transactions on Information Theory, 1982",
            "A. J. Viterbi, Error Bounds for Convolutional Codes and an Asymptotically Optimum Decoding Algorithm, IEEE Transactions on Information Theory, 1967",
            "E. Biglieri, D. Divsalar, P. J. McLane, M. K. Simon, Introduction to Trellis-Coded Modulation with Applications, Macmillan, 1991",
        ],
        workedExample:
            "Suppose the encoder is in state 0 and the pair is (1, 1). Then c0 = 1 xor 0 = 1 and c1 = 1 xor 0 xor 0 = 1, so the set-partition index is 4 + 2 + 1 = 7 and the symbol is the 315-degree point. The decoder scores all eight points against the noisy observation for every state, and the pair whose point lies nearest the observation is the one kept.",
    },
};

export default module;
