/**
 * setsketch.ts – SetSketch Cardinality Estimator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SetSketch estimates the number of distinct elements in a stream with a small
 * register array. Each element is hashed to a register j and to a geometric
 * random variable G with P(G ≥ k) = a^(−k). The register keeps the maximum
 * geometric value seen, M[j] = max(M[j], G).
 *
 * After the stream, let C[k] be the number of registers whose value is below k.
 * One element lands in a given register with probability 1/m and then exceeds k
 * with probability a^(−k), so P(M < k) = (1 − a^(−k)/m)^n and
 * E[C[k]] = m·(1 − a^(−k)/m)^n. Inverting that equation for each usable k gives
 * an estimate n_k, and the median of the usable estimates is the final answer. Unlike a HyperLogLog
 * register, a SetSketch register stores a geometric maximum, which makes the
 * estimator a simple function of the register survival counts.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Update: O(1)
 *   Space:  O(m) registers, independent of the stream length
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the m registers.
 *   - Row 1 holds the survival counts C[k].
 *   - Row 2 holds the per-k estimates n_k.
 *   - The touched register is YELLOW (comparing); the chosen estimate is GREEN
 *     (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Registers only increase, so duplicates never change the state.
 *   - The estimate depends on the multiset of register values only.
 *   - Accuracy improves with more registers, never with more stream items.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Geometric base; larger values need fewer registers but are noisier. */
const BASE = 2;

/** Hard cap on a register so a tiny hash cannot overflow the table. */
const MAX_REGISTER = 30;

/** A task for the SetSketch generator. */
interface SetSketchTask {
    stream?: number[];
    registers?: number;
}

/** A deterministic 32-bit mix of a value and a salt. */
function hash32(value: number, salt: number): number {
    let h = Math.imul(value ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35);
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d);
    h ^= h >>> 12;
    return h >>> 0;
}

/** Turn a uniform hash into a capped geometric variate. */
function geometric(hash: number): number {
    const u = (hash + 1) / 4294967297;
    const value = Math.floor(-Math.log(u) / Math.log(BASE));
    return Math.max(0, Math.min(value, MAX_REGISTER));
}

/** The survival counts and the per-k estimates implied by the registers. */
interface EstimateResult {
    counts: number[];
    estimates: { k: number; n: number }[];
    estimate: number;
}

/** Invert E[C[k]] = m·(1 − a^(−k)/m)^n for every informative k. */
function estimateFromRegisters(registers: number[], m: number): EstimateResult {
    const maxK = Math.min(24, Math.max(0, ...registers) + 2);
    const counts: number[] = [];
    const estimates: { k: number; n: number }[] = [];
    for (let k = 1; k <= maxK; k += 1) {
        const count = registers.filter((register) => register < k).length;
        counts.push(count);
        if (count > 0 && count < m) {
            const n = Math.log(count / m) / Math.log(1 - BASE ** -k / m);
            if (Number.isFinite(n) && n > 0) {
                estimates.push({ k, n: Math.round(n * 1000) / 1000 });
            }
        }
    }
    const sorted = estimates.map((entry) => entry.n).sort((a, b) => a - b);
    let estimate = 0;
    if (sorted.length > 0) {
        const middle = Math.floor(sorted.length / 2);
        estimate =
            sorted.length % 2 === 1
                ? (sorted[middle] as number)
                : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
    }
    return { counts, estimates, estimate };
}

/**
 * The SetSketch generator.
 *
 * @param input `{ stream, registers }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SetSketchTask | null) ?? {};
    const stream = Array.isArray(task.stream)
        ? task.stream.slice(0, 60)
        : [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8, 9, 7, 9];
    const m = Math.max(4, Math.min(Math.trunc(task.registers ?? 32), 64));
    const registers = new Array<number>(m).fill(0);
    let step = 0;

    const registerCells = (active: number | null, state: EntityState): VisualEntity[] =>
        registers.map((value, index) => ({
            id: `reg-${index}`,
            type: "cell" as const,
            label: String(value),
            value,
            state: index === active ? state : "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, register: index },
        }));

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
        active: number | null = null,
        state: EntityState = "comparing",
        result: EstimateResult | null = null,
    ): VisualFrame => {
        const entities = registerCells(active, state);
        if (result) {
            result.counts.forEach((count, index) => {
                entities.push({
                    id: `count-${index + 1}`,
                    type: "cell",
                    label: `C${index + 1}=${count}`,
                    value: count,
                    state: count > 0 && count < m ? "comparing" : "unvisited",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: 1, col: index, k: index + 1 },
                });
            });
            result.estimates.forEach((entry) => {
                entities.push({
                    id: `est-${entry.k}`,
                    type: "cell",
                    label: `n${entry.k}=${entry.n}`,
                    value: entry.n,
                    state: entry.n === result.estimate ? "sorted" : "visited",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: 2, col: entry.k, k: entry.k },
                });
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                registers: m,
                base: BASE,
                registerValues: [...registers],
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`SetSketch with ${m} registers – every register starts at 0.`, 0);

    let seen = 0;
    for (const value of stream) {
        const index = hash32(value, 1) % m;
        const variate = geometric(hash32(value, 2));
        seen += 1;
        yield emit(
            `Element ${value}: hash picks register ${index} and geometric value ${variate}.`,
            1,
            { element: value, index, variate },
            index,
        );
        registers[index] = Math.max(registers[index] ?? 0, variate);
        yield emit(
            `M[${index}] = max(M[${index}], ${variate}) = ${registers[index]}.`,
            2,
            { element: value, index, variate },
            index,
            "sorted",
        );
    }

    const result = estimateFromRegisters(registers, m);
    yield emit(
        `Count survival: C[k] is the number of registers below k.`,
        3,
        { elements: seen },
        null,
        "comparing",
        result,
    );
    yield emit(
        `Invert each informative k into an estimate n_k.`,
        4,
        { elements: seen },
        null,
        "comparing",
        result,
    );
    yield emit(
        `Median of the usable n_k is ${result.estimate}.`,
        5,
        { elements: seen, estimate: result.estimate },
        null,
        "sorted",
        result,
    );

    const exact = new Set(stream).size;
    yield emit(
        `Done – estimate ${result.estimate} versus ${exact} distinct elements in the stream.`,
        6,
        { elements: seen, estimate: result.estimate, exact },
        null,
        "sorted",
        result,
    );
}

/** The SetSketch module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "SetSketch turns the usual HyperLogLog trick inside out. Instead of storing a bit pattern and reading off a leading-zero count, each register stores the maximum of geometric random variables. The number of registers below a threshold k then has a clean expectation, m times (1 − a^(−k)/m) to the power n, and solving it for n is one logarithm. Different k values give different estimates, and their median balances the bias of small and large thresholds.",
        invariants: [
            "Each register is the maximum geometric value hashed to it, so it never decreases.",
            "Register contents depend only on the set of stream elements, not their order or multiplicity.",
            "C[k] is nonincreasing in k for every fixed register array.",
        ],
        correctness:
            "For one element, P(G ≥ k) = a^(−k), so P(G < k) = 1 − a^(−k), and the chance that it lands in a particular register and still stays below k is 1 − a^(−k)/m. Over n independent elements the register maximum is below k exactly when every element avoids that event, giving (1 − a^(−k)/m)^n. Summing over m registers gives E[C[k]] = m(1 − a^(−k)/m)^n. Replacing the expectation by the observed count and solving yields n_k; each n_k is therefore a method-of-moments estimate, and the median combines them robustly.",
        complexityRationale:
            "An update touches one register and takes constant time. Memory is m registers regardless of how many elements arrive. The estimator scans the register array once per k, with k bounded by the largest register plus two, so post-processing is O(m·maxK), still independent of the stream length.",
        uses: [
            "Distinct-count dashboards and network-flow cardinality",
            "Database query planners estimating result sizes",
            "Streaming analytics with a fixed memory budget",
        ],
        references: [
            "O. Ertl, New Cardinality Estimation Algorithms for HyperLogLog Sketches, arXiv:1702.01284, 2017",
            "P. Flajolet, É. Fusy, O. Gandouet, and F. Meunier, HyperLogLog: The Analysis of a Near-Optimal Cardinality Estimation Algorithm, AofA 2007",
            "R. Sedgewick, HyperBitBit, 2017 analytics notes",
        ],
        workedExample:
            "With m = 8 registers and base 2, suppose five registers are 0 and three are at least 1. Then C[1] = 5, and n_1 = log(5/8) / log(1 − 1/16) ≈ 3.04, which is a weak estimate because few registers are nonzero. At k = 3, suppose C[3] = 4; then n_3 = log(4/8) / log(1 − 1/64) ≈ 44.1. The median over the usable k values smooths these individual inversions into one estimate.",
    },
    id: "setsketch",
    name: "SetSketch",
    category: "data-structures",
    complexity: { time: "O(1) per element", space: "O(m)" },
    defaultInput: { stream: [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8, 9, 7, 9], registers: 32 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize m registers to 0 and fix the geometric base a",
        "hash each element to a register index j and a uniform u",
        "set M[j] = max(M[j], floor(-log(u)/log(a)))",
        "for each k, count C[k] = number of registers below k",
        "for 0 < C[k] < m, solve n_k = log(C[k]/m)/log(1 - a^-k/m)",
        "take the median of the usable n_k as the estimate",
        "done: report registers, survival counts, and the estimate",
    ],
};

export default module;
