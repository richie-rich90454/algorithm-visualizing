/**
 * turbo-code-decoding.ts - Iterative Turbo Decoding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A turbo code concatenates two recursive systematic convolutional (RSC)
 * encoders in parallel, the second one fed by an interleaver. The systematic
 * bits are sent once, and each encoder contributes its own parity stream.
 * Decoding runs the two soft-input soft-output decoders in turn: each one
 * computes a posterior LLR for every information bit, subtracts the channel
 * evidence and the prior it was given, and passes the remainder, the
 * extrinsic information, through the interleaver to become the other
 * decoder's prior. Iterating this exchange is what makes the code powerful:
 * each decoder sees a different permutation of the same bits, so errors that
 * look plausible to one are unlikely to the other.
 *
 * The component decoder is the BCJR algorithm on a four-state trellis in the
 * log domain. Forward and backward state metrics are combined with the branch
 * metrics, and a log-sum-exp replaces every sum of probabilities.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(I * K * S) for I iterations, K bits, and S = 4 trellis states
 *   Space: O(K * S) for the metrics of one component decode
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per information bit, height equal to the magnitude of its LLR.
 *   - The bar label shows the bit and the sign of the current LLR.
 *   - The stage being computed is YELLOW (comparing); decided bits are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - LLR convention: L = log(P(bit = 1) / P(bit = 0)).
 *   - Extrinsic = posterior - systematic - prior, so shared evidence is not
 *     counted twice.
 *   - The interleaver is a permutation and its inverse undoes it exactly.
 *   - A positive total LLR decides bit 1, a non-positive one decides bit 0.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    info: number[];
    corrupt: number[];
    iterations: number;
    interleaver: number[];
    reliability: number;
}

const DEFAULT_TASK: Task = {
    info: [1, 0, 1, 1],
    corrupt: [1],
    iterations: 3,
    interleaver: [2, 0, 3, 1],
    reliability: 2,
};

const STATES = 4;

/** Trellis tables derived from the RSC generator (7, 5) in octal. */
const NEXT: number[][] = [];
const PARITY: number[][] = [];
for (let state = 0; state < STATES; state += 1) {
    const d1 = (state >> 1) & 1;
    const d2 = state & 1;
    for (const bit of [0, 1]) {
        const feedback = bit ^ d1 ^ d2;
        NEXT[state] = NEXT[state] ?? [];
        PARITY[state] = PARITY[state] ?? [];
        (NEXT[state] as number[])[bit] = (feedback << 1) | d1;
        (PARITY[state] as number[])[bit] = feedback ^ d2;
    }
}

function normalize(input: unknown): Task {
    const raw = (input as Partial<Task> | null) ?? {};
    const info = Array.isArray(raw.info)
        ? raw.info
              .map(Number)
              .filter((bit) => bit === 0 || bit === 1)
              .slice(0, 6)
        : [];
    const bits = info.length >= 2 ? info : [...DEFAULT_TASK.info];
    const k = bits.length;
    const candidate = Array.isArray(raw.interleaver) ? raw.interleaver.map(Number) : [];
    const valid =
        candidate.length === k &&
        new Set(candidate).size === k &&
        candidate.every((value) => Number.isInteger(value) && value >= 0 && value < k);
    const interleaver = valid ? candidate : Array.from({ length: k }, (_, index) => index);
    const corrupt = Array.isArray(raw.corrupt)
        ? [
              ...new Set(
                  raw.corrupt
                      .map(Number)
                      .filter((index) => Number.isInteger(index) && index >= 0 && index < 3 * k),
              ),
          ]
        : [...DEFAULT_TASK.corrupt];
    return {
        info: bits,
        corrupt,
        interleaver,
        iterations: Math.max(
            1,
            Math.min(6, Math.floor(Number(raw.iterations ?? DEFAULT_TASK.iterations))),
        ),
        reliability: Math.max(
            0.5,
            Math.min(6, Number(raw.reliability ?? DEFAULT_TASK.reliability)),
        ),
    };
}

/** Encode with the RSC (7, 5) encoder, starting in state zero. */
function encode(bits: number[]): number[] {
    let d1 = 0;
    let d2 = 0;
    const parity: number[] = [];
    for (const bit of bits) {
        const feedback = bit ^ d1 ^ d2;
        parity.push(feedback ^ d2);
        d2 = d1;
        d1 = feedback;
    }
    return parity;
}

function logAdd(a: number, b: number): number {
    if (a === -Infinity) return b;
    if (b === -Infinity) return a;
    const maximum = Math.max(a, b);
    return maximum + Math.log(Math.exp(a - maximum) + Math.exp(b - maximum));
}

/** BCJR in the log domain: returns the posterior and the extrinsic LLRs. */
function bcjr(
    systematic: number[],
    parity: number[],
    prior: number[],
): { posterior: number[]; extrinsic: number[] } {
    const n = systematic.length;
    const gamma: number[][][] = [];
    for (let t = 0; t < n; t += 1) {
        const slice: number[][] = [];
        for (let state = 0; state < STATES; state += 1) {
            const branch: number[] = [];
            for (const bit of [0, 1]) {
                branch[bit] =
                    (systematic[t] as number) * bit +
                    (parity[t] as number) * ((PARITY[state] as number[])[bit] as number) +
                    (prior[t] as number) * bit;
            }
            slice[state] = branch;
        }
        gamma[t] = slice;
    }

    const alpha: number[][] = Array.from({ length: n + 1 }, () =>
        new Array<number>(STATES).fill(-Infinity),
    );
    (alpha[0] as number[])[0] = 0;
    for (let t = 0; t < n; t += 1) {
        for (let state = 0; state < STATES; state += 1) {
            const from = (alpha[t] as number[])[state] as number;
            if (from === -Infinity) continue;
            for (const bit of [0, 1]) {
                const next = (NEXT[state] as number[])[bit] as number;
                const value = from + ((gamma[t] as number[][])[state] as number[])[bit]!;
                (alpha[t + 1] as number[])[next] = logAdd(
                    (alpha[t + 1] as number[])[next] as number,
                    value,
                );
            }
        }
    }

    const beta: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(STATES).fill(0));
    for (let t = n - 1; t >= 0; t -= 1) {
        for (let state = 0; state < STATES; state += 1) {
            let value = -Infinity;
            for (const bit of [0, 1]) {
                const next = (NEXT[state] as number[])[bit] as number;
                const metric =
                    ((gamma[t] as number[][])[state] as number[])[bit]! +
                    ((beta[t + 1] as number[])[next] as number);
                value = logAdd(value, metric);
            }
            (beta[t] as number[])[state] = value;
        }
    }

    const posterior: number[] = [];
    const extrinsic: number[] = [];
    for (let t = 0; t < n; t += 1) {
        const totals = [0, 1].map((wanted) => {
            let value = -Infinity;
            for (let state = 0; state < STATES; state += 1) {
                const base =
                    ((alpha[t] as number[])[state] as number) +
                    ((beta[t + 1] as number[])[
                        (NEXT[state] as number[])[wanted] as number
                    ] as number);
                if (base === -Infinity) continue;
                value = logAdd(
                    value,
                    base + ((gamma[t] as number[][])[state] as number[])[wanted]!,
                );
            }
            return value;
        });
        const llr = (totals[1] as number) - (totals[0] as number);
        posterior.push(llr);
        extrinsic.push(llr - (systematic[t] as number) - (prior[t] as number));
    }
    return { posterior, extrinsic };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = normalize(input);
    const k = task.info.length;
    const { interleaver } = task;
    const inverse: number[] = new Array<number>(k).fill(0);
    interleaver.forEach((target, source) => {
        inverse[target] = source;
    });

    const systematicBits = [...task.info];
    const interleaved = interleaver.map((source) => task.info[source] as number);
    const parity1 = encode(systematicBits);
    const parity2 = encode(interleaved);
    const transmitted = [...systematicBits, ...parity1, ...parity2];
    const received = transmitted.map((bit, index) => {
        const flipped = task.corrupt.includes(index);
        const value = flipped ? 1 - bit : bit;
        return value === 1 ? task.reliability : -task.reliability;
    });
    const systematicLlr = received.slice(0, k);
    const parityLlr1 = received.slice(k, 2 * k);
    const parityLlr2 = received.slice(2 * k, 3 * k);
    const interleavedSystematic = interleaver.map((source) => systematicLlr[source] as number);

    let prior1: number[] = new Array<number>(k).fill(0);
    let prior2: number[] = new Array<number>(k).fill(0);
    let extrinsic1: number[] = new Array<number>(k).fill(0);
    let extrinsic2: number[] = new Array<number>(k).fill(0);
    let total: number[] = [...systematicLlr];
    let decision: number[] = total.map((value) => (value > 0 ? 1 : 0));
    let stage = "setup";
    let iteration = 0;
    let step = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = total.map((value, index) => {
            const state: EntityState =
                stage === "decision"
                    ? "sorted"
                    : stage === "decode-1" || stage === "decode-2"
                      ? "comparing"
                      : "visited";
            return {
                id: `bit-${index}`,
                type: "bar",
                label: `${decision[index]} : ${value.toFixed(2)}`,
                value: Math.abs(value),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: Math.abs(value),
                metadata: { index, llr: value, decision: decision[index] ?? 0 },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                stage,
                iteration,
                info: [...task.info],
                transmitted: [...transmitted],
                received: [...received],
                systematic: [...systematicLlr],
                interleavedSystematic: [...interleavedSystematic],
                parity1: [...parityLlr1],
                parity2: [...parityLlr2],
                interleaver: [...interleaver],
                prior1: [...prior1],
                prior2: [...prior2],
                extrinsic1: [...extrinsic1],
                extrinsic2: [...extrinsic2],
                total: [...total],
                decision: [...decision],
                ...extra,
            },
        };
    };

    stage = "setup";
    yield frame(
        0,
        `Info ${systematicBits.join("")}: parity 1 ${parity1.join("")}, interleaved ${interleaved.join("")}, parity 2 ${parity2.join("")}.`,
        {
            systematicBits: [...systematicBits],
            parityBits1: [...parity1],
            parityBits2: [...parity2],
            interleavedBits: [...interleaved],
        },
    );
    yield frame(
        1,
        `Receive LLRs (${task.reliability} per bit) with ${task.corrupt.length} corrupted position(s); priors start at zero.`,
    );

    for (iteration = 1; iteration <= task.iterations; iteration += 1) {
        stage = "iteration";
        yield frame(
            2,
            `Iteration ${iteration} of ${task.iterations}: exchange extrinsic information.`,
        );

        stage = "decode-1";
        const first = bcjr(systematicLlr, parityLlr1, prior1);
        extrinsic1 = first.extrinsic;
        total = first.posterior;
        decision = total.map((value) => (value > 0 ? 1 : 0));
        yield frame(
            3,
            `BCJR on trellis 1: compute forward and backward state metrics for ${k} bit(s).`,
            {
                posterior1: [...first.posterior],
            },
        );
        yield frame(
            4,
            `Extrinsic 1 = posterior 1 - systematic - prior 1 = [${extrinsic1.map((value) => value.toFixed(2)).join(", ")}].`,
        );

        stage = "interleave";
        prior2 = interleaver.map((source) => extrinsic1[source] as number);
        yield frame(
            5,
            `Interleave extrinsic 1 into the prior of decoder 2: [${prior2.map((value) => value.toFixed(2)).join(", ")}].`,
        );

        stage = "decode-2";
        const second = bcjr(interleavedSystematic, parityLlr2, prior2);
        extrinsic2 = second.extrinsic;
        yield frame(
            6,
            `BCJR on trellis 2: the same bits in a different order, so its errors decorrelate.`,
            {
                posterior2: [...second.posterior],
            },
        );
        yield frame(
            7,
            `Extrinsic 2 = posterior 2 - interleaved systematic - prior 2 = [${extrinsic2.map((value) => value.toFixed(2)).join(", ")}].`,
        );

        stage = "deinterleave";
        prior1 = inverse.map((source) => extrinsic2[source] as number);
        total = systematicLlr.map((value, index) => value + prior1[index]! + extrinsic1[index]!);
        decision = total.map((value) => (value > 0 ? 1 : 0));
        yield frame(
            8,
            `Deinterleave extrinsic 2 for the next round; total LLR = [${total.map((value) => value.toFixed(2)).join(", ")}].`,
        );
    }

    stage = "decision";
    decision = total.map((value) => (value > 0 ? 1 : 0));
    yield frame(
        9,
        `Done: decided ${decision.join("")} from the total LLRs after ${task.iterations} iteration(s).`,
    );
}

const module: AlgorithmModule = {
    id: "turbo-code-decoding",
    name: "Turbo Code Decoding",
    category: "information-theory",
    complexity: { time: "O(I·K·S)", space: "O(K·S)" },
    defaultInput: {
        ...DEFAULT_TASK,
        info: [...DEFAULT_TASK.info],
        corrupt: [...DEFAULT_TASK.corrupt],
        interleaver: [...DEFAULT_TASK.interleaver],
    },
    visualType: "array",
    run,
    pseudocode: [
        "encode u with encoder 1, interleave u, and encode it with encoder 2",
        "receive systematic and both parity streams; set the priors to zero",
        "for each iteration",
        "   run BCJR on trellis 1 with systematic, parity 1, and prior 1",
        "   extrinsic 1 <- posterior 1 - systematic - prior 1",
        "   interleave extrinsic 1 into the prior of decoder 2",
        "   run BCJR on trellis 2 with interleaved systematic and parity 2",
        "   extrinsic 2 <- posterior 2 - interleaved systematic - prior 2",
        "   deinterleave extrinsic 2 and update the total LLR",
        "done: decide each bit from its total LLR",
    ],
    education: {
        intuition:
            "Each convolutional decoder is good at correcting errors that look like a short burst, because its trellis only remembers a few bits. Two decoders separated by an interleaver see the same errors scattered in completely different places, so when one is confident about a bit it hands that confidence to the other as a hint. After a few rounds the hints reinforce the true bits and the wrong ones fade. The extrinsic rule is the key: hand over only what the other decoder has not already seen, or the same evidence would be counted twice and the decoder would become overconfident.",
        invariants: [
            "The interleaver is a permutation and the deinterleaver is its inverse.",
            "Extrinsic information excludes both the channel LLR and the prior that produced it.",
            "Each component decoder is an exact posterior computation on its own trellis.",
            "A positive total LLR decides one, a non-positive total decides zero.",
        ],
        correctness:
            "For a trellis with branch metric gamma, the forward metric alpha[t][s] is the sum over all paths ending in state s of the exponentiated path metric, and the backward metric beta[t][s] is the same for paths starting there. Their product with the branch metric, summed over states, is the exact posterior of the branch, so the log ratio of the bit-one and bit-zero sums is the posterior LLR. Subtracting the systematic and prior terms leaves exactly the new evidence produced by this decoder. Because the two decoders observe independent parity streams, exchanging that evidence as a prior never double counts, and the total LLR after any round is a valid posterior for the information bits.",
        complexityRationale:
            "One BCJR pass touches K trellis steps and four states per step with a constant amount of log-sum-exp work, so it is O(K·S). The turbo loop runs two passes per iteration, giving O(I·K·S). Only one set of forward and backward metrics is alive at a time, which is O(K·S) space.",
        uses: [
            "Third and fourth generation mobile standards (LTE, UMTS)",
            "Deep-space and satellite communication links",
            "Comparing iterative decoding with LDPC and polar codes",
        ],
        references: [
            'C. Berrou, A. Glavieux, P. Thitimajshima, "Near Shannon Limit Error-Correcting Coding and Decoding: Turbo Codes", ICC 1993',
            'L. Bahl, J. Cocke, F. Jelinek, J. Raviv, "Optimal Decoding of Linear Codes for Minimizing Symbol Error Rate", IEEE Transactions on Information Theory 1974',
            "S. Lin and D. Costello, Error Control Coding, Chapter 16",
        ],
        workedExample:
            "For u = 1011 with interleaver [2, 0, 3, 1], the second encoder sees 1101. Flipping the received systematic bit 1 gives a wrong sign there, but the first decoder notices that both parity streams disagree with that bit, so its extrinsic value is negative and large. After interleaving, the second decoder receives that hint at the correct position, its own parity check confirms it, and the next round flips the decision back to the transmitted word.",
    },
};

export default module;
