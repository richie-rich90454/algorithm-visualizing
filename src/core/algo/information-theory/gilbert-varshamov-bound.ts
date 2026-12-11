/**
 * gilbert-varshamov-bound.ts - Gilbert-Varshamov Lower Bound
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A binary code of length n and minimum distance d can have at least
 * 2^n / V(n, d-1) codewords, where V(n, r) = sum_{i=0}^{r} C(n, i) is the
 * volume of a Hamming ball of radius r. The proof is greedy: keep adding any
 * word farther than d-1 from every chosen codeword until none remain, then the
 * balls of radius d-1 around the chosen words cover the whole space, so
 * |C| * V >= 2^n. This gives a guaranteed existence bound, complementing the
 * upper bounds from sphere packing.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d * n) to form the binomial terms
 *   Space: O(d) for the displayed partial volumes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per radius i showing C(n, i) and the running ball volume.
 *   - The final row shows the total volume and the resulting lower bound.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    n?: number;
    d?: number;
}

function binomial(n: number, k: number): number {
    if (k < 0 || k > n) return 0;
    let result = 1;
    for (let i = 1; i <= k; i += 1) result = (result * (n - k + i)) / i;
    return Math.round(result);
}

function cell(row: number, col: number, label: string, value: number, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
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
    const task = (input as Task | null) ?? {};
    const n = Number.isFinite(task.n) ? Math.max(1, Math.min(20, Math.floor(task.n as number))) : 7;
    const d = Number.isFinite(task.d) ? Math.max(1, Math.min(n + 1, Math.floor(task.d as number))) : 3;
    const radius = d - 1;

    const terms: number[] = [];
    let volume = 0;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        active: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let i = 0; i <= radius; i += 1) {
            const state: EntityState = i === active ? "comparing" : terms[i] === undefined ? "idle" : "visited";
            entities.push(cell(i, 0, `i=${i}`, i, state));
            entities.push(cell(i, 1, terms[i] === undefined ? "-" : String(terms[i]), terms[i] ?? 0, state));
            const running = terms.slice(0, i + 1).reduce((sum, value) => sum + value, 0);
            entities.push(cell(i, 2, `V=${running}`, running, state));
        }
        const bound = volume > 0 ? 2 ** n / volume : 0;
        entities.push(cell(radius + 1, 0, `V=${volume}`, volume, "highlight"));
        entities.push(cell(radius + 1, 1, `A>=${bound.toFixed(3)}`, bound, "highlight"));
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                family: "gilbert-varshamov",
                n,
                d,
                volume,
                bound: Number(bound.toFixed(6)),
                ...extra,
            },
        };
    };

    yield frame(`Code length n = ${n}, minimum distance d = ${d}; bound the largest code size.`, 0, -1);
    yield frame("Initialize the Hamming-ball volume V = 0.", 1, -1);

    for (let i = 0; i <= radius; i += 1) {
        const term = binomial(n, i);
        terms.push(term);
        volume += term;
        yield frame(`Add C(${n}, ${i}) = ${term}; V is now ${volume}.`, 2, i);
    }

    yield frame(`Balls of radius ${radius} around codewords must cover all ${2 ** n} words.`, 3, -1);
    const bound = 2 ** n / volume;
    yield frame(`So at least 2^${n} / ${volume} = ${bound.toFixed(3)} codewords exist.`, 4, -1, { bound });
    yield frame(
        `Done: V = ${volume} and the Gilbert-Varshamov bound is ${bound.toFixed(3)} (at least ${Math.ceil(bound)}).`,
        5,
        -1,
        { guaranteed: Math.ceil(bound) },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Greedily pick codewords that are far apart. When no more can be added, every other word lies within distance d-1 of some chosen codeword, otherwise it could have been added. Those forbidden balls around the |C| codewords cover all 2^n words, and each ball holds V(n, d-1) words, so |C| times V is at least 2^n. This turns a covering argument into a guarantee that a decent code exists.",
        invariants: [
            "The running volume equals the sum of the binomial terms added so far.",
            "The chosen code keeps minimum distance at least d by construction.",
            "The balls of radius d-1 around a maximal code cover the whole space.",
        ],
        correctness:
            "The greedy process stops with a code C such that every word is within distance d-1 of some codeword, otherwise that word could still be added while preserving the distance. The balls of radius d-1 around the codewords therefore cover the whole space, and since each ball has V words, 2^n is at most |C| times V. Rearranging gives |C| >= 2^n / V, and because |C| is an integer it is at least the ceiling of that value.",
        complexityRationale:
            "Each binomial coefficient C(n, i) is computed in O(i) multiplications, so forming all terms up to radius d-1 costs O(d * n). Keeping one term per radius uses O(d) space.",
        uses: [
            "Proving that good error-correcting codes exist before constructing them",
            "Bounding the rate of LDPC and random linear codes",
            "Comparing constructive codes against the existential limit",
        ],
        references: [
            "Gilbert, A comparison of signalling alphabets, Bell System Technical Journal, 1952",
            "Varshamov, Estimate of the number of signals in error-correcting codes, 1957",
            "MacWilliams and Sloane, The Theory of Error-Correcting Codes, Chapter 1",
        ],
        workedExample:
            "For n = 7 and d = 3 the radius is 2 and V = 1 + 7 + 21 = 29, so the bound is 128 / 29 = 4.41: a code with at least 5 codewords must exist. The Hamming(7,4) code has 16 codewords, comfortably above the guarantee, showing the bound is existence-only and not tight.",
    },
    id: "gilbert-varshamov-bound",
    name: "Gilbert-Varshamov Bound",
    category: "information-theory",
    complexity: { time: "O(d n)", space: "O(d)" },
    defaultInput: { n: 7, d: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "input: block length n and minimum distance d",
        "set the Hamming-ball volume V = 0",
        "for i = 0 to d-1: V = V + C(n, i)",
        "the balls of radius d-1 around codewords must cover all 2^n words",
        "so a code with at least 2^n / V codewords exists",
        "done: report V and the Gilbert-Varshamov lower bound",
    ],
};

export default module;
