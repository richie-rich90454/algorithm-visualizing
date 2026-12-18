/**
 * domb-numbers.ts - Domb Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Domb numbers are
 *
 *   D[m] = sum over k of C(m, k)^2 * C(2k, k) * C(2m - 2k, m - k)
 *
 * They arise in the constant term of powers of a Laurent polynomial and are
 * another Apery-like family used in irrationality results. Building Pascal's
 * triangle once turns every binomial factor into a table lookup, so the whole
 * sequence is a two-dimensional DP that reuses overlapping subproblems.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2)
 *   Space: O(n^2) for Pascal's triangle, O(n) with rolling rows
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the Domb numbers computed so far.
 *   - Row 1 shows the terms of the current sum.
 *   - The active term is BLUE (active), the running total YELLOW (comparing),
 *     and a finished value GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every summand is a product of three binomial coefficients.
 *   - D[0] = 1, D[1] = 4, D[2] = 28, D[3] = 256.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function makeCell(
    row: number,
    col: number,
    value: number,
    shown: boolean,
    state: EntityState,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label: shown ? String(value) : "\u00b7",
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = Number.isFinite(task.n) ? Math.floor(task.n as number) : 8;
    const n = Math.max(0, Math.min(requested, 10));

    // Pascal's triangle up to row 2n, the shared subproblem table.
    const size = 2 * n + 1;
    const choose: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    for (let i = 0; i < size; i += 1) {
        choose[i]![0] = 1;
        for (let j = 1; j <= i; j += 1) {
            choose[i]![j] = (choose[i - 1]?.[j - 1] ?? 0) + (choose[i - 1]?.[j] ?? 0);
        }
    }

    const domb = new Array<number>(n + 1).fill(0);
    const terms = new Array<number>(n + 1).fill(0);
    let step = 0;
    let currentM = -1;
    let currentK = -1;
    let running = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let i = 0; i <= n; i += 1) {
            const shown = i < currentM || (i === currentM && line === 4) || line === 5;
            entities.push(
                makeCell(
                    0,
                    i,
                    domb[i] ?? 0,
                    shown,
                    states.get(`0,${i}`) ?? (shown ? "sorted" : "unvisited"),
                ),
            );
        }
        for (let k = 0; k <= currentK; k += 1) {
            entities.push(makeCell(1, k, terms[k] ?? 0, true, states.get(`1,${k}`) ?? "idle"));
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
    };

    yield frame(
        0,
        new Map(),
        `Build Pascal's triangle through row ${2 * n}; every binomial factor is now a lookup.`,
        { n, rows: size },
    );

    for (let m = 0; m <= n; m += 1) {
        currentM = m;
        currentK = -1;
        running = 0;
        yield frame(
            1,
            new Map([[`0,${m}`, "active"]]),
            `Compute D[${m}] by summing its ${m + 1} terms.`,
            { m },
        );

        for (let k = 0; k <= m; k += 1) {
            currentK = k;
            const middle = choose[m]?.[k] ?? 0;
            const central = choose[2 * k]?.[k] ?? 0;
            const mirrored = choose[2 * (m - k)]?.[m - k] ?? 0;
            const term = middle * middle * central * mirrored;
            terms[k] = term;
            yield frame(
                2,
                new Map([[`1,${k}`, "comparing"]]),
                `k = ${k}: C(${m},${k})^2 * C(${2 * k},${k}) * C(${2 * (m - k)},${m - k}) = ${term}.`,
                { m, k, term, middle, central, mirrored },
            );

            running += term;
            yield frame(
                3,
                new Map([[`1,${k}`, "active"]]),
                `Running total after k = ${k} is ${running}.`,
                { m, k, running },
            );
        }

        domb[m] = running;
        yield frame(
            4,
            new Map([[`0,${m}`, "sorted"]]),
            `D[${m}] = ${running} completes the ${m}-th Domb number.`,
            { m, value: running },
        );
    }

    yield frame(
        5,
        new Map(domb.map((_, index) => [`0,${index}`, "sorted"] as [string, EntityState])),
        `Done: D[${n}] = ${domb[n]}, the ${n}-th Domb number.`,
        { answer: domb[n] ?? 0, sequence: [...domb] },
    );
}

const module: AlgorithmModule = {
    id: "domb-numbers",
    name: "Domb Numbers",
    category: "dynamic-programming",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { n: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up Pascal's triangle C up to row 2n",
        "for m <- 0 to n: compute the m-th Domb number",
        "for k <- 0 to m: term <- C[m][k]^2 * C[2k][k] * C[2m-2k][m-k]",
        "sum <- sum + term",
        "D[m] <- sum",
        "done: D[n] is the n-th Domb number",
    ],
    education: {
        intuition:
            "Each Domb number is a weighted count of pairs of lattice paths, and its summand is a product of three binomial coefficients. Once Pascal's triangle is available, every summand is three lookups and three multiplications. The outer loop fills one sequence entry at a time while the inner loop walks the terms of that entry, so the work is the number of cells in a triangular table.",
        invariants: [
            "C[i][j] holds the exact binomial coefficient for every i up to 2n.",
            "After the inner loop for m, D[m] equals the full sum over k.",
            "The running total is the prefix of the m-th summands.",
        ],
        correctness:
            "Pascal's rule builds every binomial coefficient correctly by induction on the row. For a fixed m the inner loop visits each k from 0 to m exactly once and adds the defined summand, so the running total after the loop is exactly the defining sum for D[m]. The outer loop repeats this for every m, which proves the final sequence.",
        complexityRationale:
            "Pascal's triangle has (2n+1)(2n+2)/2 entries, each one addition. The double sum for the Domb numbers adds sum over m of (m+1) terms, which is n(n+1)/2 more constant-time steps. Both are O(n^2), and storing the triangle is the dominant O(n^2) space cost.",
        uses: [
            "Testing hypergeometric summation identities",
            "Studying Apery-like sequences and their congruences",
            "A worked example of a double DP over a triangular table",
        ],
        references: [
            "Domb, 'On the theory of cooperative phenomena in crystals', 1960",
            "Zeilberger, 'The method of creative telescoping', Journal of Symbolic Computation, 1991",
        ],
        workedExample:
            "For m = 2 the terms are k=0: 1 * 1 * 6 = 6, k=1: 4 * 2 * 2 = 16, and k=2: 1 * 6 * 1 = 6, totaling D[2] = 28. For m = 3 the terms are 1 * 1 * 20 = 20, 9 * 2 * 6 = 108, 9 * 6 * 2 = 108, and 1 * 20 * 1 = 20, totaling 256.",
    },
};

export default module;
