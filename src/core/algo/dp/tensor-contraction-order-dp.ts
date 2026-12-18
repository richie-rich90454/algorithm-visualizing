/**
 * tensor-contraction-order-dp.ts - Tensor Contraction Ordering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Contracting a network of tensors can be done in many orders, and the number
 * of scalar multiplications differs enormously between them. For a subset S of
 * tensors, let boundary(S) be the indices that still appear an odd number of
 * times in S - the open legs of the contracted block - and let size(S) be the
 * product of their dimensions. Splitting S into A and B costs
 *
 *   cost[A] + cost[B] + product of dimensions on boundary(A) union boundary(B)
 *
 * and the DP takes the cheapest split of every subset:
 *
 *   cost[S] = min over A, B partition of S of cost[A] + cost[B] + join(A, B)
 *
 * Replaying the saved splits yields a full contraction tree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^n)
 *   Space: O(2^n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The subset being solved is YELLOW (comparing).
 *   - The two halves under test are BLUE (active).
 *   - The final optimal contraction tree is GREEN (sorted).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Tensor {
    name: string;
    indices: number[];
}

interface Input {
    tensors?: Tensor[];
    dimensions?: number[];
}

const DEFAULT_TENSORS: Tensor[] = [
    { name: "T0", indices: [0, 1] },
    { name: "T1", indices: [1, 2] },
    { name: "T2", indices: [2, 3] },
    { name: "T3", indices: [3, 0] },
];
const DEFAULT_DIMENSIONS = [2, 3, 2, 3];

function makeCells(cost: number[], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    return cost.map((value, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: value < 0 ? `${index.toString(2)}: \u00b7` : `${index.toString(2)}: ${value}`,
        value: value < 0 ? "unreached" : value,
        state: states.get(String(index)) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { mask: index },
    }));
}

function boundary(mask: number, tensors: Tensor[]): Set<number> {
    const parity = new Set<number>();
    for (let i = 0; i < tensors.length; i += 1) {
        if ((mask & (1 << i)) === 0) continue;
        for (const index of tensors[i]?.indices ?? []) {
            if (parity.has(index)) parity.delete(index);
            else parity.add(index);
        }
    }
    return parity;
}

function product(indices: Set<number>, dimensions: number[]): number {
    let total = 1;
    for (const index of indices) total *= dimensions[index] ?? 1;
    return total;
}

function normalize(input: unknown): { tensors: Tensor[]; dimensions: number[] } {
    const task = (input as Input | null) ?? {};
    const tensors = (
        Array.isArray(task.tensors) && task.tensors.length > 0 ? task.tensors : DEFAULT_TENSORS
    ).slice(0, 8);
    const dimensions =
        Array.isArray(task.dimensions) && task.dimensions.length > 0
            ? task.dimensions
            : DEFAULT_DIMENSIONS;
    return { tensors, dimensions };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { tensors, dimensions } = normalize(input);
    const n = tensors.length;
    const total = 1 << n;
    const bounds: Set<number>[] = Array.from({ length: total }, (_v, mask) =>
        boundary(mask, tensors),
    );
    const sizes: number[] = bounds.map((set) => product(set, dimensions));
    const cost = new Array<number>(total).fill(-1);
    const split = new Array<number>(total).fill(-1);
    for (let i = 0; i < n; i += 1) cost[1 << i] = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(cost),
        edges: [],
        description: `${n} tensors with dimensions [${dimensions.join(", ")}]; singletons cost zero.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { tensors: n, subsets: total },
    };
    step += 1;

    for (let mask = 1; mask < total; mask += 1) {
        if ((mask & (mask - 1)) === 0) continue;
        yield {
            stepNumber: step,
            entities: makeCells(cost, new Map<string, EntityState>([[String(mask), "comparing"]])),
            edges: [],
            description: `Solve subset ${mask.toString(2)} with ${sizes[mask]} open elements.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { mask, size: sizes[mask] ?? 1 },
        };
        step += 1;
        const low = mask & -mask;
        let best = Number.POSITIVE_INFINITY;
        let bestSub = -1;
        for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
            if ((sub & low) === 0) continue;
            const other = mask ^ sub;
            if (other === 0) continue;
            yield {
                stepNumber: step,
                entities: makeCells(
                    cost,
                    new Map<string, EntityState>([
                        [String(mask), "comparing"],
                        [String(sub), "active"],
                        [String(other), "active"],
                    ]),
                ),
                edges: [],
                description: `Split ${mask.toString(2)} into ${sub.toString(2)} and ${other.toString(2)}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { mask, a: sub, b: other },
            };
            step += 1;
            const union = new Set<number>([...(bounds[sub] ?? []), ...(bounds[other] ?? [])]);
            const join = product(union, dimensions);
            const candidate = (cost[sub] ?? -1) + (cost[other] ?? -1) + join;
            yield {
                stepNumber: step,
                entities: makeCells(
                    cost,
                    new Map<string, EntityState>([
                        [String(mask), "comparing"],
                        [String(sub), "active"],
                        [String(other), "active"],
                    ]),
                ),
                edges: [],
                description: `Candidate ${cost[sub]} + ${cost[other]} + join ${join} = ${candidate}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { mask, a: sub, b: other, candidate },
            };
            step += 1;
            if (candidate < best) {
                best = candidate;
                bestSub = sub;
                cost[mask] = best;
                split[mask] = bestSub;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        cost,
                        new Map<string, EntityState>([[String(mask), "sorted"]]),
                    ),
                    edges: [],
                    description: `cost[${mask.toString(2)}] improved to ${best}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { mask, cost: best, a: bestSub, b: mask ^ bestSub },
                };
                step += 1;
            }
        }
    }

    const states = new Map<string, EntityState>();
    const stack = [total - 1];
    while (stack.length > 0) {
        const mask = stack.pop() as number;
        states.set(String(mask), "sorted");
        const sub = split[mask] ?? -1;
        if (sub > 0) {
            stack.push(sub, mask ^ sub);
        }
    }
    const answer = cost[total - 1] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(cost, states),
        edges: [],
        description: `Cheapest contraction cost ${answer} over the full network.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { answer },
    };
}

const module: AlgorithmModule = {
    id: "tensor-contraction-order-dp",
    name: "Tensor Contraction Ordering",
    category: "dynamic-programming",
    complexity: { time: "O(3^n)", space: "O(2^n)" },
    defaultInput: { tensors: DEFAULT_TENSORS, dimensions: DEFAULT_DIMENSIONS },
    visualType: "grid",
    run,
    pseudocode: [
        "set up cost over all subsets, with singletons costing zero",
        "for each subset mask of two or more tensors in increasing order",
        "for each split of mask into nonempty a and b",
        "candidate <- cost[a] + cost[b] + product of dimensions on the union boundary",
        "if candidate improves cost[mask], set cost[mask] <- candidate and remember the split",
        "answer <- cost[full set], then replay the saved splits as a contraction tree",
    ],
    education: {
        intuition:
            "When two tensor blocks are contracted, every index they share is summed out and every index they still expose must be multiplied over. The work is the product of all dimensions involved. Different orders leave different indices open at different times, so the total work varies. Since the cheapest way to contract a set only depends on that set, a DP over subsets can reuse the answer for every smaller block instead of re-exploring it.",
        invariants: [
            "cost[S] is the minimum work to reduce the tensors in S to one block.",
            "boundary(S) contains exactly the indices open after S is contracted.",
            "Splits are considered once by fixing the lowest set bit in a.",
        ],
        correctness:
            "Any contraction tree for S has a top split into A and B, whose subtrees cost at least cost[A] and cost[B]. The join work depends only on the two boundary sets, so the DP candidate is no worse than that tree, and it is achievable by using the optimal subtrees. Minimizing over all splits therefore finds the optimum. Because proper subsets are numerically smaller, their values are final before S is processed, and induction on popcount proves correctness.",
        complexityRationale:
            "Every subset of n tensors is solved, and each is split into submasks. The number of subset-split pairs is about 3^n, so the time is O(3^n). Boundary sets, sizes, costs, and splits each hold 2^n entries, giving O(2^n) space.",
        uses: [
            "Compiling tensor expressions in deep learning frameworks",
            "Contracting tensor networks in quantum simulation",
            "Optimizing large sums of products in probabilistic inference",
        ],
        references: [
            "Pfeifer, Haegeman, and Verstraete, Faster identification of optimal contraction sequences for tensor networks, Physical Review E, 2014",
            "Gray and Kourtis, Hyper-optimized tensor network contraction, Quantum, 2021",
        ],
        workedExample:
            "For the four-tensor ring with dimensions a=2, b=3, c=2, d=3, merging the two adjacent pairs costs 12 + 12 and the final scalar merge costs 4, for 28. Merging opposite pairs first costs 18 + 18 and then 9, for 45, so the DP keeps the adjacent-pair tree.",
    },
};

export default module;
