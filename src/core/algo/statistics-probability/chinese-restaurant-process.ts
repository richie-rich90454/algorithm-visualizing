/**
 * chinese-restaurant-process.ts - Chinese Restaurant Process
 *
 * Customers enter a restaurant one at a time. Customer n sits at an existing
 * table with probability proportional to how many people already sit there, or
 * opens a new table with probability proportional to a concentration
 * parameter alpha. The result is an exchangeable distribution over partitions,
 * the basic building block of Dirichlet process mixtures.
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

function makeBars(sizes: number[], active: number): VisualEntity[] {
    return sizes.map((size, index) => ({
        id: `table-${index}`,
        type: "bar" as const,
        label: `T${index} size=${size}`,
        value: size,
        state: index === active ? ("highlight" as const) : ("idle" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { table: index, size },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { customers?: number; alpha?: number; seed?: number } | null) ?? {};
    const customers =
        typeof task.customers === "number"
            ? Math.min(500, Math.max(1, Math.floor(task.customers)))
            : 10;
    const alpha = typeof task.alpha === "number" && task.alpha > 0 ? task.alpha : 1;
    const seed = typeof task.seed === "number" ? task.seed : 2024;
    const random = mulberry32(seed);

    const sizes: number[] = [1];
    const assignments: number[] = [0];
    const metaBase = { customers, alpha, seed };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(sizes, 0),
        edges: [],
        description: `The first customer opens table 0; concentration alpha=${alpha}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...metaBase, sizes: [...sizes], assignments: [...assignments] },
    };
    step += 1;

    for (let n = 2; n <= customers; n += 1) {
        const denominator = n - 1 + alpha;
        const probabilities = sizes.map((size) => size / denominator);
        const newTableProbability = alpha / denominator;

        yield {
            stepNumber: step,
            entities: makeBars(sizes, -1),
            edges: [],
            description: `Customer ${n}: join table k with probability size_k / (${n - 1} + ${alpha}) = ${probabilities.map((p) => p.toFixed(3)).join(", ")}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { ...metaBase, customer: n, probabilities, newTableProbability },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(sizes, -1),
            edges: [],
            description: `Otherwise open a new table with probability alpha / (n - 1 + alpha) = ${newTableProbability.toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { ...metaBase, customer: n, newTableProbability },
        };
        step += 1;

        const u = random();
        let chosen = sizes.length;
        let cumulative = 0;
        for (let k = 0; k < probabilities.length; k += 1) {
            cumulative += probabilities[k] ?? 0;
            if (u < cumulative) {
                chosen = k;
                break;
            }
        }
        const openedNew = chosen === sizes.length;
        if (openedNew) {
            sizes.push(0);
        }
        assignments.push(chosen);

        yield {
            stepNumber: step,
            entities: makeBars(sizes, chosen),
            edges: [],
            description: `Uniform draw ${u.toFixed(4)} selects ${openedNew ? "a new table" : `table ${chosen}`}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { ...metaBase, customer: n, draw: u, chosen, openedNew },
        };
        step += 1;

        sizes[chosen] = (sizes[chosen] ?? 0) + 1;
        yield {
            stepNumber: step,
            entities: makeBars(sizes, chosen),
            edges: [],
            description: `Seat customer ${n} at table ${chosen}; sizes are now ${sizes.join(", ")}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { ...metaBase, customer: n, sizes: [...sizes], assignments: [...assignments] },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(sizes, -1),
        edges: [],
        description: `Done: ${customers} customers occupy ${sizes.length} tables with sizes ${sizes.join(", ")}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...metaBase, sizes: [...sizes], assignments: [...assignments], done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The Chinese restaurant process builds a random partition one customer at a time. Popular tables attract more customers because their probability grows with their size, yet a new table is always possible. This produces a few large clusters and many small ones, exactly the behavior wanted in nonparametric clustering where the number of clusters is not fixed in advance.",
        invariants: [
            "The table sizes sum to the number of customers seated so far.",
            "The number of tables is between one and the number of customers.",
            "The probabilities of all choices, existing tables plus a new one, sum to one.",
        ],
        correctness:
            "At customer n there are n-1 seated customers. Assigning probability size_k / (n-1+alpha) to table k and alpha / (n-1+alpha) to a new table gives total (n-1+alpha)/(n-1+alpha) = 1, so it is a valid distribution. The product of these conditional probabilities defines the exchangeable partition distribution, and the seating generated is a draw from it.",
        complexityRationale:
            "For n customers each step inspects at most n tables, so the total time is O(n^2) and the table list plus assignments take O(n) space.",
        uses: [
            "Dirichlet process mixture models and topic models",
            "Nonparametric clustering with an unknown cluster count",
            "Generative models of partitions in population genetics",
        ],
        references: [
            "Aldous, Exchangeability and Related Topics, Ecole d'Ete de Probabilites de Saint-Flour, 1985",
            "Teh et al., Hierarchical Dirichlet Processes, Journal of the American Statistical Association, 2006",
        ],
        workedExample:
            "With alpha = 1 and one table of size 1, the second customer joins it with probability 1/2 or opens a new table with probability 1/2. If a new table opens, the third customer sees probabilities 1/3, 1/3 for the two tables and 1/3 for a new one.",
    },
    id: "chinese-restaurant-process",
    name: "Chinese Restaurant Process",
    category: "statistics-probability",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { customers: 10, alpha: 1, seed: 2024 },
    visualType: "array",
    run,
    pseudocode: [
        "seat the first customer at a new table",
        "for each new customer n, compute the probability of joining each existing table: size / (n - 1 + alpha)",
        "the remaining probability alpha / (n - 1 + alpha) opens a new table",
        "draw a table from that distribution and seat the customer",
        "update the table sizes and the assignment",
        "done: report the table sizes and the number of tables",
    ],
};

export default module;
