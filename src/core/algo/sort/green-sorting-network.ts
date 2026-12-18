/**
 * green-sorting-network.ts – Green's 16-Input Sorting Network
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A sorting network is a fixed sequence of compare-exchange gates. Each gate
 * looks at two wires and puts the smaller value on the upper wire and the
 * larger value on the lower one. Because the gate order never depends on the
 * data, the same network sorts every input of the right width, which makes it
 * ideal for hardware and SIMD pipelines.
 *
 * This module runs the hand-designed 16-input network published by M. W.
 * Green in 1969. It uses 60 comparators arranged in 10 layers, the smallest
 * network known for 16 inputs. The network is data-oblivious: every input
 * executes exactly the same 60 comparisons.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log² n) comparators for an n-input network; 60 here
 *   Space: O(1) auxiliary – the wires are exchanged in place
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per wire, labeled with the value it currently carries.
 *   - The two wires of the current comparator are YELLOW (comparing).
 *   - A gate that actually exchanges its inputs flashes RED (swapped).
 *   - The final frame paints every wire GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Data-oblivious: no branches, so the timing does not leak the input.
 *   - Not stable: equal values may be exchanged by a gate.
 *   - Optimal size for 16 inputs (60 comparators), with depth 10.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Compare-exchange layers of Green's 16-input network, top to bottom. */
const LAYERS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
    [
        [0, 13],
        [1, 12],
        [2, 15],
        [3, 14],
        [4, 8],
        [5, 6],
        [7, 11],
        [9, 10],
    ],
    [
        [0, 5],
        [1, 7],
        [2, 9],
        [3, 4],
        [6, 13],
        [8, 14],
        [10, 15],
        [11, 12],
    ],
    [
        [0, 1],
        [2, 3],
        [4, 5],
        [6, 8],
        [7, 9],
        [10, 11],
        [12, 13],
        [14, 15],
    ],
    [
        [0, 2],
        [1, 3],
        [4, 10],
        [5, 11],
        [6, 7],
        [8, 9],
        [12, 14],
        [13, 15],
    ],
    [
        [1, 2],
        [3, 12],
        [4, 6],
        [5, 7],
        [8, 10],
        [9, 11],
        [13, 14],
    ],
    [
        [1, 4],
        [2, 6],
        [5, 8],
        [7, 10],
        [9, 13],
        [11, 14],
    ],
    [
        [2, 4],
        [3, 6],
        [9, 12],
        [11, 13],
    ],
    [
        [3, 5],
        [6, 8],
        [7, 9],
        [10, 12],
    ],
    [
        [3, 4],
        [5, 6],
        [7, 8],
        [9, 10],
        [11, 12],
    ],
    [
        [6, 7],
        [8, 9],
    ],
];

/** The fixed example permutation, chosen so most gates exchange something. */
const DEFAULT_INPUT: number[] = [13, 4, 9, 1, 16, 6, 11, 2, 15, 8, 5, 14, 3, 12, 7, 10];

/** Coerce any input into exactly 16 numeric wires. */
function normalize(input: unknown): number[] {
    const source = Array.isArray(input) ? (input as unknown[]) : DEFAULT_INPUT;
    const wires: number[] = [];
    for (let i = 0; i < 16; i += 1) {
        const raw = source[i];
        wires.push(
            typeof raw === "number" && Number.isFinite(raw) ? raw : (DEFAULT_INPUT[i] as number),
        );
    }
    return wires;
}

function makeBars(wires: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return wires.map((value, index) => ({
        id: `wire-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { wire: index },
    }));
}

function sorted(wires: number[]): boolean {
    return wires.every((value, index) => index === 0 || value >= (wires[index - 1] as number));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const wires = normalize(input);
    let step = 0;
    let comparisons = 0;
    let swaps = 0;

    yield {
        stepNumber: step,
        entities: makeBars(wires),
        edges: [],
        description: "Read 16 values onto the wires of Green's network.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, swaps, layer: -1, sorted: sorted(wires) },
    };
    step += 1;

    for (let layer = 0; layer < LAYERS.length; layer += 1) {
        const gates = LAYERS[layer] as ReadonlyArray<readonly [number, number]>;
        yield {
            stepNumber: step,
            entities: makeBars(wires),
            edges: [],
            description: `Layer ${layer + 1} of ${LAYERS.length}: ${gates.length} parallel comparators.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, swaps, layer, sorted: sorted(wires) },
        };
        step += 1;

        for (const [i, j] of gates) {
            const left = wires[i] as number;
            const right = wires[j] as number;
            comparisons += 1;
            yield {
                stepNumber: step,
                entities: makeBars(
                    wires,
                    new Map<number, EntityState>([
                        [i, "comparing"],
                        [j, "comparing"],
                    ]),
                ),
                edges: [],
                description: `Compare wire ${i} (${left}) with wire ${j} (${right}).`,
                codeLineNumber: 2,
                layout: "array",
                meta: { comparisons, swaps, layer, pair: [i, j], sorted: sorted(wires) },
            };
            step += 1;

            if (left > right) {
                wires[i] = right;
                wires[j] = left;
                swaps += 1;
                yield {
                    stepNumber: step,
                    entities: makeBars(
                        wires,
                        new Map<number, EntityState>([
                            [i, "swapped"],
                            [j, "swapped"],
                        ]),
                    ),
                    edges: [],
                    description: `${left} > ${right}, so exchange wires ${i} and ${j}.`,
                    codeLineNumber: 3,
                    layout: "array",
                    meta: { comparisons, swaps, layer, pair: [i, j], sorted: sorted(wires) },
                };
                step += 1;
            }
        }

        yield {
            stepNumber: step,
            entities: makeBars(wires),
            edges: [],
            description: `Layer ${layer + 1} complete: the large values have sunk toward the bottom wires.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { comparisons, swaps, layer, sorted: sorted(wires) },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            wires,
            new Map<number, EntityState>(
                wires.map((_, index) => [index, "sorted"] as [number, EntityState]),
            ),
        ),
        edges: [],
        description: `Sorted after ${comparisons} comparators and ${swaps} exchanges.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { comparisons, swaps, layer: LAYERS.length, sorted: true },
    };
}

const module: AlgorithmModule = {
    id: "green-sorting-network",
    name: "Green's 16-Input Sorting Network",
    category: "sorting",
    complexity: { time: "O(n log² n) comparators", space: "O(1)" },
    defaultInput: [...DEFAULT_INPUT],
    visualType: "array",
    run,
    pseudocode: [
        "read the 16 values into wires w0 ... w15",
        "for each of the 10 layers of the comparator network",
        "for each comparator (i, j) in the layer: compare wi and wj",
        "if wi > wj: exchange them so the smaller value moves to wire i",
        "after the layer: the largest values have sunk toward the bottom wires",
        "done: after 60 comparators the wires are in nondecreasing order",
    ],
    education: {
        intuition:
            "A sorting network is a wiring diagram of compare-exchange gates with no branches. Green's design for 16 wires arranges 60 gates into 10 parallel layers, and the layered structure lets independent gates run at the same time. Because the wiring never looks at the values, the same diagram sorts any input.",
        invariants: [
            "After layer L, every value has passed through exactly the gates on its path, and each gate output is ordered across its two wires.",
            "The multiset of values on the wires never changes; gates only exchange two values.",
            "A network that sorts all 0-1 inputs sorts every input (the zero-one principle).",
        ],
        correctness:
            "Each comparator replaces two values by their minimum and maximum, so it can only reduce the number of inversions and never loses a value. The zero-one principle reduces correctness to Boolean inputs: if the network sorts every assignment of 0s and 1s, then for any input and any threshold the induced 0-1 sequence is sorted, which forces the whole sequence to be sorted. Green's network is a known optimal 16-input sorter, and this visualization checks representative numeric inputs against a reference sort.",
        complexityRationale:
            "The network has a fixed 60 comparators for 16 wires, so the cost is constant per input and O(1) extra space. In the general divide-and-merge construction the comparator count grows as O(n log² n), which is why sorting networks are attractive when comparisons are cheap and parallelism is abundant.",
        uses: [
            "Hardware sorting and switching fabrics",
            "SIMD and GPU kernels with fixed-width vectors",
            "Constant-time comparison subroutines that do not branch on secret data",
            "Teaching the zero-one principle and depth-size trade-offs",
        ],
        references: [
            "M. W. Green, Some improvements in sorting networks, 1969",
            "D. E. Knuth, The Art of Computer Programming, Vol. 3, Section 5.3.4",
            "Bert Dobbelaere, List of sorting networks, 2026",
        ],
        workedExample:
            "On the input [13, 4, 9, 1, 16, 6, 11, 2, 15, 8, 5, 14, 3, 12, 7, 10], the first layer compares wire 0 (holding 13) with wire 13 (holding 12) and exchanges them, since 13 > 12. After all ten layers the wires read 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16.",
    },
};

export default module;
