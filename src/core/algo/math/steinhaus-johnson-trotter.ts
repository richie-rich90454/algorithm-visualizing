import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const raw = typeof task.n === "number" ? Math.trunc(task.n) : 3;
    const n = raw >= 1 && raw <= 5 ? raw : 3;

    const perm = Array.from({ length: n }, (_, index) => index);
    const dir = new Array<number>(n).fill(-1);
    const seen: number[][] = [[...perm]];
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        highlight: number[] = [],
        highlightState: EntityState = "comparing",
    ): VisualFrame => {
        const entities: VisualEntity[] = perm.map((value, index) => ({
            id: `bar-${index}`,
            type: "bar" as const,
            label: String(value),
            value: value + 1,
            state: highlight.includes(index) ? highlightState : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, direction: dir[index] ?? -1 },
        }));
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { permutation: perm.join(" "), visited: seen.length },
        };
    };

    yield frame(`Start with ${perm.join(" ")} and every element pointing left.`, 0);

    // shortcut: a guard caps the loop at far more than n! steps, remove it only with a proof of termination
    for (let guard = 0; guard < 100000; guard += 1) {
        let mobile = -1;
        for (let i = 0; i < n; i += 1) {
            const target = i + (dir[i] as number);
            if (target >= 0 && target < n && (perm[i] as number) > (perm[target] as number)) {
                if (mobile === -1 || (perm[i] as number) > (perm[mobile] as number)) mobile = i;
            }
        }
        if (mobile === -1) break;

        const target = mobile + (dir[mobile] as number);
        yield frame(
            `Largest mobile element ${perm[mobile]} points ${(dir[mobile] as number) === -1 ? "left" : "right"} toward ${perm[target]}.`,
            1,
            [mobile, target],
            "comparing",
        );

        [perm[mobile], perm[target]] = [perm[target] as number, perm[mobile] as number];
        [dir[mobile], dir[target]] = [dir[target] as number, dir[mobile] as number];
        const moved = perm[target] as number;
        yield frame(`Swap the pair: the permutation is now ${perm.join(" ")}.`, 2, [mobile, target], "swapped");

        for (let i = 0; i < n; i += 1) {
            if ((perm[i] as number) > moved) dir[i] = -(dir[i] as number);
        }
        yield frame(`Reverse the direction of every element larger than ${moved}.`, 3);

        seen.push([...perm]);
        yield frame(`Record permutation ${perm.join(" ")}.`, 4, [], "sorted");
    }

    yield frame(`Done: all ${seen.length} permutations of ${n} elements were visited once.`, 5, [], "sorted");
}

const module: AlgorithmModule = {
    id: "steinhaus-johnson-trotter",
    name: "Steinhaus-Johnson-Trotter",
    category: "math",
    complexity: { time: "O(n * n!)", space: "O(n)" },
    defaultInput: { n: 3 },
    visualType: "array",
    run,
    pseudocode: [
        "start with 0 1 ... n−1 and every element pointing left",
        "find the largest element that is larger than its neighbor in its direction",
        "swap it with that neighbor",
        "reverse the direction of every element larger than the moved one",
        "record the permutation",
        "done: all n! permutations visited exactly once",
    ],
    education: {
        intuition:
            "Steinhaus-Johnson-Trotter lists every permutation so that consecutive ones differ by a single swap of adjacent elements. Each element carries a direction; the largest element that can still move one step in its direction is swapped, and then every larger element flips direction.",
        invariants: [
            "Each recorded permutation is distinct and differs from the previous one by one adjacent transposition.",
            "After a swap, all elements larger than the moved value point away from the region already exhausted.",
            "The algorithm stops exactly when no element can move in its direction.",
        ],
        correctness:
            "The classic induction argument shows that the list for n elements consists of n copies of the list for n−1, arranged around the moving largest element n−1. Within each copy the smaller elements follow the same rule, and between copies only n−1 swaps with a neighbor, which is again an adjacent transposition. Because each copy is a complete permutation list and n−1 visits every gap exactly once, all n! permutations appear with no repetition.",
        complexityRationale:
            "There are n! permutations and each transition does O(n) work to find the largest mobile element and flip directions, giving O(n · n!) time. Only the permutation, the directions, and the recorded list are stored, so the working space is O(n) beyond the output.",
        uses: [
            "Enumerating permutations for exhaustive search and testing",
            "Generating adjacent-transposition orders for hardware and routing",
            "Teaching inductive combinatorial generation",
        ],
        references: [
            "Johnson, Generation of permutations by adjacent transposition, 1963",
            "Trotter, Algorithm 115: Perm, 1962",
            "Knuth, The Art of Computer Programming, Vol. 4A, Section 7.2.1.2",
        ],
        workedExample:
            "For n = 3 the order is 012, 021, 201, 210, 120, 102. Every step swaps one adjacent pair, and all six permutations appear once.",
    },
};

export default module;
