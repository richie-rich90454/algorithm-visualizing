/**
 * schroeppel-shamir-subset-sum.ts – Schroeppel-Shamir Subset Sum
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Decides whether some subset of the weights sums to the target. The classic
 * meet-in-the-middle stores all 2^(n/2) pair sums, which is far too much
 * memory. Schroeppel-Shamir splits the items into four groups of n/4, sorts
 * each group's subset sums, and walks the two pair-sum streams in opposite
 * directions with heaps:
 *
 *   A + B ascending   (min-heap over (i, j) with j growing)
 *   C + D descending  (max-heap over (i, j) with j shrinking)
 *
 * If A + B + C + D is too small, advance the A + B stream; if it is too large,
 * advance the C + D stream; equality is a solution. Memory is O(2^(n/4)).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^(n/2)) pair-sum comparisons in the worst case
 *   Space: O(2^(n/4)) for the four sorted lists and the heaps
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Group A is BLUE (active), B is GREEN (visited).
 *   - Group C is PINK (highlight), D is ORANGE (path).
 *   - The items in the current stream entries are YELLOW (comparing).
 *   - The matching subset is GREEN (sorted) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Memory is exponential in n/4 instead of n/2.
 *   - The heaps only ever hold one entry per index of the first group.
 *   - The two streams are monotone, so the two-pointer advance is valid.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface Entry {
    sum: number;
    i: number;
    j: number;
}

interface SumEntry {
    sum: number;
    indices: number[];
}

const DEFAULT_WEIGHTS = [3, 7, 11, 2, 5, 8, 13, 4, 6, 9, 1, 10];
const DEFAULT_TARGET = 27;
const GROUP_STATES: VisualEntity["state"][] = ["active", "visited", "highlight", "path"];

/** A small binary heap with a caller-supplied ordering. */
class Heap {
    private data: Entry[] = [];
    constructor(private readonly compare: (a: Entry, b: Entry) => number) {}

    get size(): number {
        return this.data.length;
    }

    push(entry: Entry): void {
        this.data.push(entry);
        let index = this.data.length - 1;
        while (index > 0) {
            const parent = (index - 1) >> 1;
            const current = this.data[index] as Entry;
            const up = this.data[parent] as Entry;
            if (this.compare(current, up) >= 0) break;
            this.data[index] = up;
            this.data[parent] = current;
            index = parent;
        }
    }

    pop(): Entry | undefined {
        const top = this.data[0];
        const last = this.data.pop();
        if (this.data.length > 0 && last) {
            this.data[0] = last;
            let index = 0;
            for (;;) {
                const left = index * 2 + 1;
                const right = left + 1;
                let smallest = index;
                if (
                    left < this.data.length &&
                    this.compare(this.data[left] as Entry, this.data[smallest] as Entry) < 0
                ) {
                    smallest = left;
                }
                if (
                    right < this.data.length &&
                    this.compare(this.data[right] as Entry, this.data[smallest] as Entry) < 0
                ) {
                    smallest = right;
                }
                if (smallest === index) break;
                const current = this.data[index] as Entry;
                this.data[index] = this.data[smallest] as Entry;
                this.data[smallest] = current;
                index = smallest;
            }
        }
        return top;
    }
}

/** All subset sums of a group, sorted ascending with deterministic ties. */
function subsetSums(indices: number[], weights: number[]): SumEntry[] {
    const result: SumEntry[] = [];
    const count = 1 << indices.length;
    for (let mask = 0; mask < count; mask += 1) {
        let sum = 0;
        const chosen: number[] = [];
        for (let bit = 0; bit < indices.length; bit += 1) {
            if (mask & (1 << bit)) {
                const item = indices[bit] as number;
                sum += weights[item] ?? 0;
                chosen.push(item);
            }
        }
        result.push({ sum, indices: chosen });
    }
    result.sort((a, b) => a.sum - b.sum || a.indices.join(",").localeCompare(b.indices.join(",")));
    return result;
}

function makeBars(
    weights: number[],
    groupOf: number[],
    current: Set<number>,
    solution: Set<number>,
): VisualEntity[] {
    return weights.map((weight, index) => {
        const group = groupOf[index] ?? 0;
        let state: VisualEntity["state"] = GROUP_STATES[group] ?? "unvisited";
        if (current.has(index)) state = "comparing";
        if (solution.has(index)) state = "sorted";
        return {
            id: `item-${index}`,
            type: "bar",
            label: String(weight),
            value: weight,
            state,
            x: index * 55,
            y: 0,
            width: 0,
            height: 0,
            metadata: { item: index, group, weight },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { weights?: number[]; target?: number } | null) ?? {};
    const weights =
        Array.isArray(task.weights) && task.weights.length > 0 ? task.weights : DEFAULT_WEIGHTS;
    const target = typeof task.target === "number" ? task.target : DEFAULT_TARGET;
    const n = Math.min(weights.length, 24);
    if (n < 4) {
        let step = 0;
        yield {
            stepNumber: step,
            entities: makeBars(weights, [], new Set(), new Set()),
            edges: [],
            description: "Need at least four items to split into four groups.",
            codeLineNumber: 0,
            layout: "array",
            meta: { n },
        };
        return;
    }

    const groupOf = new Array<number>(n).fill(0);
    const groups: number[][] = [[], [], [], []];
    for (let i = 0; i < n; i += 1) {
        const g = Math.min(3, Math.floor((i * 4) / n));
        groupOf[i] = g;
        (groups[g] as number[]).push(i);
    }

    let step = 0;

    // Frame 0: the split.
    yield {
        stepNumber: step,
        entities: makeBars(weights, groupOf, new Set(), new Set()),
        edges: [],
        description: `Split ${n} items into groups of sizes ${groups.map((g) => g.length).join(", ")}; target ${target}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, target },
    };
    step += 1;

    const [aIdx, bIdx, cIdx, dIdx] = groups as [number[], number[], number[], number[]];
    const A = subsetSums(aIdx, weights);
    const B = subsetSums(bIdx, weights);
    const C = subsetSums(cIdx, weights);
    const D = subsetSums(dIdx, weights);

    // Frame 1: the four lists are enumerated.
    yield {
        stepNumber: step,
        entities: makeBars(weights, groupOf, new Set(), new Set()),
        edges: [],
        description: `Enumerated ${A.length}, ${B.length}, ${C.length}, ${D.length} subset sums for A, B, C, D.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { n, target, sizes: [A.length, B.length, C.length, D.length] },
    };
    step += 1;

    // Frame 2: sorted lists.
    yield {
        stepNumber: step,
        entities: makeBars(weights, groupOf, new Set(), new Set()),
        edges: [],
        description: `Each group's sums are sorted: A [${A.map((e) => e.sum).join(", ")}].`,
        codeLineNumber: 2,
        layout: "array",
        meta: { n, target },
    };
    step += 1;

    const abHeap = new Heap((x, y) => x.sum - y.sum || x.i - y.i || x.j - y.j);
    for (let i = 0; i < A.length; i += 1) {
        abHeap.push({ sum: (A[i] as SumEntry).sum + (B[0] as SumEntry).sum, i, j: 0 });
    }
    const cdHeap = new Heap((x, y) => y.sum - x.sum || x.i - y.i || y.j - x.j);
    for (let i = 0; i < C.length; i += 1) {
        cdHeap.push({
            sum: (C[i] as SumEntry).sum + (D[D.length - 1] as SumEntry).sum,
            i,
            j: D.length - 1,
        });
    }

    // Frame 3: heaps initialized.
    yield {
        stepNumber: step,
        entities: makeBars(weights, groupOf, new Set(), new Set()),
        edges: [],
        description: "Initialized the A + B min-heap and the C + D max-heap.",
        codeLineNumber: 3,
        layout: "array",
        meta: { n, target, abSize: abHeap.size, cdSize: cdHeap.size },
    };
    step += 1;

    const popAb = (): Entry | null => {
        const entry = abHeap.pop();
        if (!entry) return null;
        return entry;
    };
    const popCd = (): Entry | null => {
        const entry = cdHeap.pop();
        if (!entry) return null;
        return entry;
    };

    let abEntry: Entry | null = null;
    let cdEntry: Entry | null = null;
    let solution: number[] | null = null;
    let comparisons = 0;
    let guard = 0;

    const advanceAb = (): void => {
        if (!abEntry) return;
        const entry = abEntry;
        if (entry.j + 1 < B.length) {
            abHeap.push({
                sum: (A[entry.i] as SumEntry).sum + (B[entry.j + 1] as SumEntry).sum,
                i: entry.i,
                j: entry.j + 1,
            });
        }
        abEntry = popAb();
    };
    const advanceCd = (): void => {
        if (!cdEntry) return;
        const entry = cdEntry;
        if (entry.j - 1 >= 0) {
            cdHeap.push({
                sum: (C[entry.i] as SumEntry).sum + (D[entry.j - 1] as SumEntry).sum,
                i: entry.i,
                j: entry.j - 1,
            });
        }
        cdEntry = popCd();
    };

    abEntry = popAb();
    cdEntry = popCd();

    while (abEntry && cdEntry && guard < 100000) {
        guard += 1;
        comparisons += 1;
        const total = abEntry.sum + cdEntry.sum;
        const current = new Set<number>([
            ...(A[abEntry.i] as SumEntry).indices,
            ...(B[abEntry.j] as SumEntry).indices,
            ...(C[cdEntry.i] as SumEntry).indices,
            ...(D[cdEntry.j] as SumEntry).indices,
        ]);

        yield {
            stepNumber: step,
            entities: makeBars(weights, groupOf, current, new Set()),
            edges: [],
            description: `Pop the smallest A + B = ${abEntry.sum} and largest C + D = ${cdEntry.sum}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { n, target, ab: abEntry.sum, cd: cdEntry.sum },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(weights, groupOf, current, new Set()),
            edges: [],
            description: `Compare total ${total} with target ${target}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { n, target, total, comparisons },
        };
        step += 1;

        if (total === target) {
            solution = [...current];
            yield {
                stepNumber: step,
                entities: makeBars(weights, groupOf, current, new Set(solution)),
                edges: [],
                description: `Match: ${abEntry.sum} + ${cdEntry.sum} = ${target} using items {${solution.join(", ")}}.`,
                codeLineNumber: 5,
                layout: "array",
                meta: { n, target, ab: abEntry.sum, cd: cdEntry.sum, comparisons },
            };
            step += 1;
            break;
        }

        if (total < target) {
            advanceAb();
            yield {
                stepNumber: step,
                entities: makeBars(weights, groupOf, current, new Set()),
                edges: [],
                description: `Sum ${total} < ${target}: push the next B partner and pop A + B.`,
                codeLineNumber: 6,
                layout: "array",
                meta: { n, target, total, comparisons },
            };
        } else {
            advanceCd();
            yield {
                stepNumber: step,
                entities: makeBars(weights, groupOf, current, new Set()),
                edges: [],
                description: `Sum ${total} > ${target}: push the next D partner and pop C + D.`,
                codeLineNumber: 6,
                layout: "array",
                meta: { n, target, total, comparisons },
            };
        }
        step += 1;
    }

    const solutionSet = new Set(solution ?? []);
    yield {
        stepNumber: step,
        entities: makeBars(weights, groupOf, new Set(), solutionSet),
        edges: [],
        description: solution
            ? `Subset sum ${target} found with items {${solution.join(", ")}} after ${comparisons} comparisons.`
            : `No subset sums to ${target} after ${comparisons} comparisons.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { n, target, found: solution !== null, solution: solution ?? [], comparisons },
    };
}

/** The Schroeppel-Shamir module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Subset sum asks whether some of the weights add to a target. Meet-in-the-middle pairs up two halves, but storing every pair sum costs 2^(n/2) memory. Schroeppel-Shamir splits the items into four groups instead, enumerates only 2^(n/4) sums per group, and generates the pair sums lazily from two heaps: A + B from smallest upward and C + D from largest downward. A too-small total means the A + B side must grow; a too-large total means the C + D side must shrink.",
        invariants: [
            "Each heap holds at most one entry per index of its first group.",
            "The A + B stream is nondecreasing and the C + D stream is nonincreasing.",
            "Every popped pair is the next smallest (or largest) available pair sum.",
            "The reported indices form a subset of the items whose weights sum to the target.",
        ],
        correctness:
            "Every subset is a union of one subset from each group, so it corresponds to a pair of pair-sums A+B and C+D. Both heaps enumerate their pair sums in sorted order, so the two-pointer walk never skips a candidate: if the total is below the target, no C+D value at or below the current one can help, so A+B must increase; if above, C+D must decrease. Equality is therefore found whenever a solution exists, and the recorded index sets have exactly the target sum.",
        complexityRationale:
            "Each group list has 2^(n/4) entries. The heaps are that large, and the two streams advance at most 2^(n/2) times in total, giving O(2^(n/2)) time and O(2^(n/4)) space. The classic meet-in-the-middle needs O(2^(n/2)) space.",
        uses: [
            "Cryptanalysis of knapsack-based ciphers",
            "Low-memory exact subset-sum and birthday-style searches",
            "Teaching space-time tradeoffs in exponential algorithms",
        ],
        references: [
            "Schroeppel and Shamir, A T = O(2^(n/2)), S = O(2^(n/4)) algorithm for certain NP-complete problems, SIAM Journal on Computing 10 (1981)",
            "Horowitz and Sahni, Computing partitions with applications to the knapsack problem, Journal of the ACM 21 (1974)",
        ],
        workedExample:
            "With weights 3, 7, 11, 2, 5, 8, 13, 4, 6, 9, 1, 10 and target 27, the subset {11, 8, 6, 2} sums to 27. The four groups each contribute a subset, and the two heaps meet when A+B equals 13 and C+D equals 14.",
    },
    id: "schroeppel-shamir-subset-sum",
    name: "Schroeppel-Shamir Subset Sum",
    category: "dynamic-programming",
    complexity: { time: "O(2^(n/2))", space: "O(2^(n/4))" },
    defaultInput: { weights: DEFAULT_WEIGHTS, target: DEFAULT_TARGET },
    visualType: "array",
    run,
    pseudocode: [
        "split the items into four groups A, B, C, D",
        "enumerate every subset sum of each group",
        "sort each group's sums in increasing order",
        "initialize a min-heap for A + B and a max-heap for C + D",
        "pop the smallest A + B and the largest C + D",
        "compare (A + B) + (C + D) with the target",
        "if too small push the next B partner; if too large push the next D partner",
        "done: report the matching subset or that none was found",
    ],
};

export default module;
