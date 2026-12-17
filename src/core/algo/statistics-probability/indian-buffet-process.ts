/**
 * indian-buffet-process.ts - Bayesian Nonparametric Feature Allocation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Indian buffet process generates an infinite binary matrix in which rows
 * are customers and columns are latent features, or dishes. Customer one takes
 * a Poisson distributed number of dishes. Each later customer samples every
 * existing dish in proportion to how many earlier customers took it, then
 * samples brand new dishes at a rate that shrinks with the customer index. The
 * result is a distribution over sparse feature assignments with no fixed number
 * of columns, which is why it is used as a prior for binary latent traits.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * K) for n customers and K realized dishes
 *   Space: O(n * K) for the binary matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One cell per customer-dish pair: the current customer's row is yellow,
 *     earlier rows are green, and fresh dishes are highlighted.
 *   - Meta exposes the acceptance probability of every existing dish.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface IbpInput {
    customers?: number;
    alpha?: number;
    seed?: number;
}

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Knuth's inverse-transform Poisson sampler, driven by the seeded generator. */
export function poisson(lambda: number, rng: () => number): number {
    const limit = Math.exp(-Math.max(1e-12, lambda));
    let k = 0;
    let product = 1;
    do {
        k += 1;
        product *= rng();
    } while (product > limit);
    return k - 1;
}

function makeCells(
    matrix: number[][],
    dishCount: number,
    activeRow: number,
    changed: Set<number>,
    final: boolean,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        for (let col = 0; col < dishCount; col += 1) {
            const value = matrix[row]?.[col] ?? 0;
            let state: EntityState;
            if (final) {
                state = value ? "sorted" : "idle";
            } else if (row === activeRow && changed.has(col)) {
                state = "swapped";
            } else if (row === activeRow) {
                state = value ? "comparing" : "idle";
            } else {
                state = value ? "visited" : "unvisited";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value ? "1" : "0",
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as IbpInput | null) ?? {};
    const customers = Math.min(60, Math.max(2, Math.floor(Number(task.customers ?? 8)) || 8));
    const alpha = typeof task.alpha === "number" && task.alpha > 0 ? task.alpha : 1.5;
    const seed = Math.max(1, Math.floor(Number(task.seed ?? 11)) || 11);
    const rng = makeRng(seed);
    const matrix: number[][] = [];
    let dishCount = 0;

    let step = 0;
    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Concentration alpha = ${alpha}; start with no customers and no dishes.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { customers: 0, dishes: 0, alpha, seed, usage: [] },
    };
    step += 1;

    const firstDishes = poisson(alpha, rng);
    matrix.push(new Array<number>(firstDishes).fill(1));
    dishCount = firstDishes;
    yield {
        stepNumber: step,
        entities: makeCells(
            matrix,
            dishCount,
            0,
            new Set(Array.from({ length: dishCount }, (_value, index) => index)),
            false,
        ),
        edges: [],
        description: `Customer 1 takes all ${firstDishes} dishes drawn from Poisson(${alpha}).`,
        codeLineNumber: 1,
        layout: "grid",
        meta: {
            customers: 1,
            dishes: dishCount,
            newDishes: firstDishes,
            usage: new Array<number>(dishCount).fill(1),
        },
    };
    step += 1;

    for (let customer = 1; customer < customers; customer += 1) {
        const n = customer + 1;
        const usage = Array.from({ length: dishCount }, (_value, col) =>
            matrix.reduce((total, row) => total + (row[col] ?? 0), 0),
        );
        const probabilities = usage.map((count) => count / n);
        yield {
            stepNumber: step,
            entities: makeCells(matrix, dishCount, customer, new Set<number>(), false),
            edges: [],
            description: `Customer ${n} starts: consider the ${dishCount} existing dishes.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { customers: customer, dishes: dishCount, usage, probabilities },
        };
        step += 1;

        const row: number[] = probabilities.map((probability) => (rng() < probability ? 1 : 0));
        yield {
            stepNumber: step,
            entities: makeCells([...matrix, row], dishCount, customer, new Set<number>(), false),
            edges: [],
            description: `Existing dish k is taken with probability m_k over n: ${probabilities.map((value) => value.toFixed(3)).join(", ")}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                customers: customer,
                dishes: dishCount,
                usage,
                probabilities,
                taken: row.slice(),
            },
        };
        step += 1;

        const newDishes = poisson(alpha / n, rng);
        yield {
            stepNumber: step,
            entities: makeCells([...matrix, row], dishCount, customer, new Set<number>(), false),
            edges: [],
            description: `Draw Poisson(alpha over n) = ${newDishes} new dishes for customer ${n}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { customers: customer, dishes: dishCount, newDishes },
        };
        step += 1;

        const changed = new Set<number>();
        for (let col = dishCount; col < dishCount + newDishes; col += 1) {
            changed.add(col);
            row.push(1);
            matrix.forEach((previous) => previous.push(0));
        }
        matrix.push(row);
        dishCount += newDishes;
        yield {
            stepNumber: step,
            entities: makeCells(matrix, dishCount, customer, changed, false),
            edges: [],
            description: `Append ${newDishes} columns; the matrix is now ${matrix.length} by ${dishCount}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { customers: matrix.length, dishes: dishCount, newDishes },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(matrix, dishCount, customer, new Set<number>(), false),
            edges: [],
            description: `Record customer ${n}: ${row.reduce((total, value) => total + value, 0)} dishes taken in total.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: {
                customers: matrix.length,
                dishes: dishCount,
                usage: Array.from({ length: dishCount }, (_value, col) =>
                    matrix.reduce((total, current) => total + (current[col] ?? 0), 0),
                ),
            },
        };
        step += 1;
    }

    const usage = Array.from({ length: dishCount }, (_value, col) =>
        matrix.reduce((total, row) => total + (row[col] ?? 0), 0),
    );
    yield {
        stepNumber: step,
        entities: makeCells(matrix, dishCount, -1, new Set<number>(), true),
        edges: [],
        description: `Done: ${customers} customers and ${dishCount} dishes; busiest dish used by ${Math.max(0, ...usage)} customers.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            customers: matrix.length,
            dishes: dishCount,
            usage,
            expectedDishes: alpha * harmonic(customers),
            converged: true,
        },
    };
}

/** Harmonic number H_n, used for the expected dish count. */
export function harmonic(n: number): number {
    let total = 0;
    for (let i = 1; i <= n; i += 1) {
        total += 1 / i;
    }
    return total;
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine an infinite buffet where dishes already exist once someone has tried them. A new customer sees dishes in proportion to their popularity, so common dishes spread and rare ones fade, while entirely new dishes keep appearing at a slower and slower rate. The matrix of who tried what is sparse and has no fixed width, which makes it a natural prior for latent binary features.",
        invariants: [
            "Every realized dish has been taken by at least one customer.",
            "Customer one always takes every dish that exists after its turn.",
            "The expected number of dishes after n customers is alpha times the n-th harmonic number.",
        ],
        correctness:
            "The construction is the de Finetti representation of the two-parameter Indian buffet process with discount zero. By exchangeability, the conditional probability that customer n takes an existing dish is exactly its previous usage count divided by n, which is the predictive rule of the underlying beta process. New dishes arrive as a Poisson process of rate alpha over n, so the total dish count has expectation alpha times the harmonic number. Every generated matrix is therefore a draw from the same exchangeable distribution regardless of customer order.",
        complexityRationale:
            "Each customer scans the realized dishes to compute usage and acceptance probabilities, and appending a column touches every earlier row, so the work is O(n * K). The matrix itself needs O(n * K) storage.",
        uses: [
            "Latent feature models for binary data such as gene presence",
            "Dictionary learning with an unknown number of atoms",
            "Modeling user preferences without fixing the item count",
        ],
        references: [
            "Griffiths and Ghahramani, The Indian Buffet Process: An Introduction and Review, JMLR 2011",
            "Thibaux and Jordan, Hierarchical Beta Processes and the Indian Buffet Process, AISTATS 2007",
            "Ghahramani, Probabilistic Machine Learning and Artificial Intelligence, Nature 2015",
        ],
        workedExample:
            "With alpha = 1.5 and eight customers, the expected number of dishes is 1.5 times the eighth harmonic number, about 4.1. Customer one might take two dishes. Customer two then takes each of them with probability one half and draws Poisson(0.75) new ones. By customer eight an existing dish used by five of seven earlier customers is taken with probability five eighths.",
    },
    id: "indian-buffet-process",
    name: "Indian Buffet Process",
    category: "statistics-probability",
    complexity: { time: "O(n * K)", space: "O(n * K)" },
    defaultInput: { customers: 8, alpha: 1.5, seed: 11 },
    visualType: "grid",
    run,
    pseudocode: [
        "set concentration alpha and start with an empty binary matrix",
        "the first customer tries Poisson(alpha) dishes and takes them all",
        "for each later customer n",
        "draw a number of new dishes from Poisson(alpha / n)",
        "append that many new columns and set them for this customer",
        "record the matrix and the number of dishes",
        "done: report the dish usage counts",
    ],
};

export default module;
