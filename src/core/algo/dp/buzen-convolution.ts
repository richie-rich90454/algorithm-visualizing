/**
 * buzen-convolution.ts – Buzen's Convolution Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A closed queueing network has K service centers and N customers that
 * circulate forever. Under the product-form assumptions, the steady-state
 * probability of a population vector (n_1, ..., n_K) is proportional to
 *
 *     product over k of D[k]^n_k,
 *
 * where D[k] is the service demand of center k. The normalization constant is
 *
 *     G(N, K) = sum over n_1 + ... + n_K = N of product D[k]^n_k.
 *
 * Buzen's convolution evaluates G without enumerating every vector:
 *
 *     G(0, k) = 1                     for every center k
 *     G(n, 0) = D[0]^n                for n > 0
 *     G(n, k) = G(n, k-1) + D[k] * G(n-1, k).
 *
 * Why DP works: G(n, k) splits the vectors by how many customers sit at
 * center k, so each cell reuses the solution without that center and the
 * solution with one fewer customer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K·N)
 *   Space: O(K·N)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - The left and upper source cells are PINK (highlight).
 *   - The final normalization constant is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Throughput of the network is 1 / G(N, K).
 *   - Utilization of center k is D[k] * G(N-1, K) / G(N, K).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build cell entities for the convolution table.
 *
 * @param matrix The G table, rows indexed by customers and columns by center.
 * @param filled Which cells already hold a final value.
 * @param states Optional `row,col` to state overrides.
 * @returns Cell entities with row and column metadata.
 */
function makeCells(
    matrix: number[][],
    filled: (row: number, col: number) => boolean,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        for (let col = 0; col < (matrix[row]?.length ?? 0); col += 1) {
            const value = matrix[row]?.[col] ?? 0;
            const isFilled = filled(row, col);
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: isFilled ? String(value) : "·",
                value,
                state: states.get(`${row},${col}`) ?? (isFilled ? "idle" : "unvisited"),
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

/**
 * The Buzen convolution generator.
 *
 * @param input `{ demands, customers }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { demands?: number[]; customers?: number } | null) ?? {};
    const rawDemands = Array.isArray(task.demands) ? task.demands : [];
    const demands =
        rawDemands.length > 0 &&
        rawDemands.every((d) => typeof d === "number" && Number.isFinite(d) && d >= 0)
            ? rawDemands
            : [1, 2, 3];
    const requested = task.customers;
    const customers =
        typeof requested === "number" && Number.isInteger(requested) && requested > 0 && requested <= 12
            ? requested
            : 3;

    const K = demands.length;
    const N = customers;
    const dp: number[][] = Array.from({ length: N + 1 }, () => new Array<number>(K).fill(0));

    for (let k = 0; k < K; k += 1) {
        dp[0][k] = 1;
    }
    const d0 = demands[0] ?? 1;
    for (let n = 1; n <= N; n += 1) {
        dp[n][0] = Math.pow(d0, n);
    }

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(dp, (row, col) => row === 0 || col === 0),
        edges: [],
        description: `Initialize: G[0][k] = 1 for every center and G[n][0] = ${d0}^n.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { demands: [...demands], customers: N },
    };
    step += 1;

    for (let k = 1; k < K; k += 1) {
        const demand = demands[k] ?? 0;
        yield {
            stepNumber: step,
            entities: makeCells(
                dp,
                (row, col) => row === 0 || col === 0 || col < k,
                new Map<string, EntityState>([[`0,${k}`, "highlight"]]),
            ),
            edges: [],
            description: `Add center ${k} with service demand ${demand}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { k, demand },
        };
        step += 1;

        for (let n = 1; n <= N; n += 1) {
            const filled = (row: number, col: number): boolean =>
                row === 0 || col === 0 || col < k || (col === k && row <= n - 1);

            yield {
                stepNumber: step,
                entities: makeCells(dp, filled, new Map<string, EntityState>([[`${n},${k}`, "comparing"]])),
                edges: [],
                description: `Customers n = ${n}: combine center ${k - 1} with one more customer at center ${k}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { k, n },
            };
            step += 1;

            const left = dp[n][k - 1] ?? 0;
            yield {
                stepNumber: step,
                entities: makeCells(
                    dp,
                    filled,
                    new Map<string, EntityState>([
                        [`${n},${k}`, "comparing"],
                        [`${n},${k - 1}`, "highlight"],
                    ]),
                ),
                edges: [],
                description: `left = G[${n}][${k - 1}] = ${left}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { k, n, left },
            };
            step += 1;

            const previous = dp[n - 1][k] ?? 0;
            const up = demand * previous;
            yield {
                stepNumber: step,
                entities: makeCells(
                    dp,
                    filled,
                    new Map<string, EntityState>([
                        [`${n},${k}`, "comparing"],
                        [`${n - 1},${k}`, "highlight"],
                    ]),
                ),
                edges: [],
                description: `up = D[${k}] × G[${n - 1}][${k}] = ${demand} × ${previous} = ${up}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { k, n, up },
            };
            step += 1;

            dp[n][k] = left + up;
            yield {
                stepNumber: step,
                entities: makeCells(
                    dp,
                    (row, col) => row === 0 || col === 0 || col < k || (col === k && row <= n),
                    new Map<string, EntityState>([[`${n},${k}`, "comparing"]]),
                ),
                edges: [],
                description: `G[${n}][${k}] = ${left} + ${up} = ${dp[n][k]}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { k, n, value: dp[n][k] },
            };
            step += 1;
        }
    }

    const normalization = dp[N][K - 1] ?? 0;
    const states = new Map<string, EntityState>([[`${N},${K - 1}`, "sorted"]]);
    yield {
        stepNumber: step,
        entities: makeCells(dp, () => true, states),
        edges: [],
        description: `Normalization constant G(${N}, ${K}) = ${normalization}; throughput = ${normalization > 0 ? 1 / normalization : 0}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { normalization, throughput: normalization > 0 ? 1 / normalization : 0 },
    };
}

/** The Buzen convolution module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "In a closed queueing network a fixed number of customers circulate among service centers. The product-form steady-state distribution weights each population vector by the product of service demands raised to the customer counts at each center. Buzen's algorithm adds one service center at a time and computes the total weight, the normalization constant, with a two-dimensional table.",
        invariants: [
            "G(n, k) is the total weight of all population vectors of n customers over centers 0 through k.",
            "G(0, k) equals one because the empty vector has weight one.",
            "Every vector is counted exactly once by splitting on the number of customers at center k.",
        ],
        correctness:
            "Any vector over centers 0 through k either places zero customers at center k, contributing to G(n, k-1), or places at least one, in which case removing one customer from center k leaves a vector counted by G(n-1, k) and multiplies the weight by D[k]. The two cases partition the vectors, so the recurrence is exact. Induction on n and k proves every cell final.",
        complexityRationale:
            "The table has (N+1)·K cells and each cell does constant work, giving O(K·N) time. The full table is kept for display, so space is O(K·N); keeping only one column reduces it to O(N).",
        uses: [
            "Performance prediction for computer systems and manufacturing cells",
            "Computing throughput and utilization in closed queueing networks",
            "Capacity planning for service systems with a fixed customer population",
        ],
        references: [
            "Buzen, Computational algorithms for closed queueing networks with exponential servers, Communications of the ACM 16(9), 1973",
            "Reiser and Lavenberg, Mean-value analysis of closed multichain queueing networks, Journal of the ACM 27(2), 1980",
            "Lazowska et al., Quantitative System Performance, Chapter 6",
        ],
        workedExample:
            "With demands [1, 2, 3] and 3 customers, the table reaches G(3, 3) = 90. The ten population vectors contribute weights from (3,0,0)=1 and (0,0,3)=27 up to (0,1,2)=18, and they sum to 90.",
    },
    id: "buzen-convolution",
    name: "Buzen's Convolution Algorithm",
    category: "dynamic-programming",
    complexity: { time: "O(K·N)", space: "O(K·N)" },
    defaultInput: { demands: [1, 2, 3], customers: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up G[0][k] <- 1 for every center k and G[n][0] <- D[0]^n",
        "for each service center k from 1 to K-1",
        "  for each customer count n from 1 to N",
        "    left <- G[n][k-1]",
        "    up <- D[k] * G[n-1][k]",
        "    G[n][k] <- left + up",
        "answer <- G[N][K-1] is the normalization constant",
    ],
};

export default module;
