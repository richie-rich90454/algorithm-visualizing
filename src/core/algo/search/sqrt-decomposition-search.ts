/**
 * sqrt-decomposition-search.ts – Sqrt Decomposition Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Searches a *sorted* array by splitting it into blocks of about √n. It
 * first compares the target against each block's last element, skipping
 * whole blocks that end too low, then linear-scans inside the first block
 * that could hold the target. Balancing √n blocks against √n elements per
 * block keeps both phases at O(√n).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(√n) – at most √n block skips plus √n in-block checks
 *   Space: O(1) auxiliary – only the block size and scan index
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Skipped and candidate blocks are PINK (highlight).
 *   - Each in-block probe is YELLOW (comparing).
 *   - A hit turns GREEN (sorted); a miss ends all IDLE.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires a sorted array; the block size ⌊√n⌋ is provably optimal.
 *   - The simpler cousin of jump search, with explicit block structure.
 *   - Shows how preprocessing an array into blocks buys sublinear search.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(arr: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return arr.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { array?: number[]; target?: number } | null) ?? {};
    const arr = Array.isArray(task.array)
        ? [...(task.array as number[])]
        : [2, 4, 6, 8, 10, 12, 14, 16, 18];
    const target = typeof task.target === "number" ? task.target : 14;
    let step = 0;
    let comparisons = 0;

    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: `Sqrt-decomposition search for ${target} in ${arr.length} sorted elements.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, target },
    };
    step += 1;
    if (arr.length === 0) {
        yield {
            stepNumber: step,
            entities: makeBars(arr),
            edges: [],
            description: "Empty array holds nothing, so there is nothing to search.",
            codeLineNumber: 5,
            layout: "array",
            meta: { comparisons, target },
        };
        return;
    }
    const block = Math.max(1, Math.floor(Math.sqrt(arr.length)));
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: `Block size is ⌊√${arr.length}⌋ = ${block}; skipping whole blocks of ${target} first.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, target, block },
    };
    step += 1;
    const frameBudget = 400;
    let capped = false;
    let candidate = 0;
    for (let b = 0; b * block < arr.length; b += 1) {
        if (step >= frameBudget) {
            capped = true;
            break;
        }
        const last = Math.min((b + 1) * block - 1, arr.length - 1);
        const lastVal = arr[last] as number;
        comparisons += 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr),
            edges: [],
            description: `Block ${b} covers [${b * block}..${last}] and ends at ${lastVal}; comparing with ${target}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, target },
        };
        step += 1;
        if (lastVal >= target) {
            candidate = b;
            const states = new Map<number, EntityState>();
            for (let i = b * block; i <= last; i += 1) states.set(i, "highlight");
            yield {
                stepNumber: step,
                entities: makeBars(arr, states),
                edges: [],
                description: `Block ${b} ends at ${lastVal} ≥ ${target} – scanning inside it.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { comparisons, target },
            };
            step += 1;
            break;
        }
        candidate = b + 1;
        const states = new Map<number, EntityState>();
        for (let i = b * block; i <= last; i += 1) states.set(i, "highlight");
        yield {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description: `Block ${b} ends at ${lastVal} < ${target}, so discard the whole block.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { comparisons, target },
        };
        step += 1;
    }
    let foundIndex = -1;
    if (!capped) {
        const start = candidate * block;
        const end = Math.min(start + block - 1, arr.length - 1);
        for (let i = start; i <= end; i += 1) {
            if (step >= frameBudget) {
                capped = true;
                break;
            }
            const v = arr[i] as number;
            comparisons += 1;
            const hit = v === target;
            yield {
                stepNumber: step,
                entities: makeBars(arr, new Map([[i, "comparing"]])),
                edges: [],
                description: `Scanning block ${candidate} [${start}..${end}]: ${v} at index ${i} ${hit ? "equals" : "is not"} ${target}.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { comparisons, target },
            };
            step += 1;
            if (hit) {
                foundIndex = i;
                break;
            }
        }
    }
    if (foundIndex >= 0) {
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map([[foundIndex, "sorted"]])),
            edges: [],
            description: `Found ${target} at index ${foundIndex} after ${comparisons} comparisons.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { comparisons, target, foundIndex },
        };
    } else if (capped) {
        yield {
            stepNumber: step,
            entities: makeBars(arr),
            edges: [],
            description: "Stopped at the frame cap before the search finished: undecided.",
            codeLineNumber: 5,
            layout: "array",
            meta: { comparisons, target, undecided: true },
        };
    } else {
        yield {
            stepNumber: step,
            entities: makeBars(arr),
            edges: [],
            description: `${target} is absent after ${comparisons} block-plus-scan comparisons.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { comparisons, target },
        };
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Sqrt decomposition splits a sorted array into blocks of about sqrt(n). It compares the target with each block's last element to skip entire blocks, then linear-scans the one block that could contain it.",
        invariants: [
            "Blocks are ordered, so a block ending below the target cannot contain it.",
            "The target, if present, lies in the first block whose end is at least the target.",
        ],
        correctness:
            "Skipping blocks whose maximum is below the target is safe by sortedness; scanning the first viable block finds the target or proves absence because earlier blocks were too low and later ones start higher.",
        complexityRationale:
            "There are about sqrt(n) blocks and each holds about sqrt(n) elements, so O(sqrt n) time checking block ends plus scanning one block; only a block size and index are stored, O(1) space.",
        uses: [
            "Searching sorted arrays with cheap block indexing",
            "Range-query preprocessing",
            "Teaching block decomposition trade-offs",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 6.2.1",
            "Sedgewick and Wayne, Algorithms, Section 1.1 exercises",
        ],
        workedExample:
            "For [2,4,6,8,10,12,14,16,18] with target 14 and blocks of three, block ends 6 and 12 are skipped; the third block [14,16,18] is scanned and 14 found at index 6.",
    },
    id: "sqrt-decomposition-search",
    name: "Sqrt Decomposition Search",
    category: "searching",
    complexity: { time: "O(√n)", space: "O(1)" },
    defaultInput: { array: [2, 4, 6, 8, 10, 12, 14, 16, 18], target: 14 },
    visualType: "array",
    run,
    pseudocode: [
        "start with block ← ⌊√n⌋ over the sorted array",
        "for each block: compare its last element with target",
        "if block end ≥ target: stop skipping, target is inside",
        "else discard the whole block and test the next one",
        "linear-scan the surviving block and compare each element",
        "done: return found index or report target absent",
    ],
};

export default module;
