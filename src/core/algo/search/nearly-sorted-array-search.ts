/**
 * nearly-sorted-array-search.ts – Nearly Sorted Array Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In a nearly sorted array every element sits at most k positions from its
 * sorted slot (here k = 1, so each value moved by at most one). The algorithm
 * walks the array two steps at a time and checks the window [i-1, i, i+1]:
 * the target, if present near i, must appear inside that window. Finding it
 * ends the search; otherwise the scan jumps ahead by two. It is a tiny
 * specialization of searching in k-sorted data, where a heap would handle
 * larger k.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) worst – each element is examined at most twice
 *   Space: O(1) auxiliary – only the index and a 3-element window
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The 3-element window under test is YELLOW (comparing).
 *   - A hit turns GREEN (sorted); a miss ends all IDLE.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires a k-sorted array with k = 1 for this exact window logic.
 *   - Shows how a displacement promise turns linear search into strided
 *     checks without missing any candidate.
 *   - The general k-sorted case uses a min-heap of size k+1 instead.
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
    const task = (input as { array?: number[]; target?: number; k?: number } | null) ?? {};
    const arr = Array.isArray(task.array) ? [...(task.array as number[])] : [3, 1, 2, 4, 6, 5];
    const target = typeof task.target === "number" ? task.target : 5;
    const k = typeof task.k === "number" && task.k >= 0 ? Math.floor(task.k) : 1;
    let step = 0;
    let comparisons = 0;

    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: `Searching nearly sorted array (k=${k}) of ${arr.length} elements for target ${target}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, target, k },
    };
    step += 1;
    if (arr.length === 0) {
        yield {
            stepNumber: step,
            entities: makeBars(arr),
            edges: [],
            description: `Empty array holds nothing, so target ${target} is absent.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { comparisons, target, k },
        };
        return;
    }
    const stride = Math.max(1, 2 * k);
    let foundIndex = -1;
    for (let i = 0; i < arr.length; i += stride) {
        const window: number[] = [];
        for (let idx = Math.max(0, i - k); idx <= Math.min(arr.length - 1, i + k); idx += 1) {
            window.push(idx);
        }
        comparisons += window.length;
        const states = new Map<number, EntityState>(
            window.map((idx) => [idx, "comparing"] as [number, EntityState]),
        );
        const values = window.map((idx) => `${arr[idx]}@${idx}`).join(", ");
        const hit = window.find((idx) => arr[idx] === target);
        if (hit !== undefined) {
            foundIndex = hit;
            if (step < 11) {
                yield {
                    stepNumber: step,
                    entities: makeBars(arr, states),
                    edges: [],
                    description: `Window centered at ${i} holds ${values}: it contains ${target} at index ${hit}, stopping the scan.`,
                    codeLineNumber: 2,
                    layout: "array",
                    meta: { comparisons, target, k, center: i, foundIndex: hit },
                };
                step += 1;
            }
            break;
        }
        if (step >= 11) continue;
        yield {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description: `Window centered at ${i} holds ${values}: no match for ${target}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, target, k, center: i },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description: `Advancing the scan by ${stride} to center ${i + stride}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { comparisons, target, k, center: i },
        };
        step += 1;
    }
    if (foundIndex >= 0) {
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map([[foundIndex, "sorted"]])),
            edges: [],
            description: `Found target ${target} at index ${foundIndex} after ${comparisons} comparisons.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { comparisons, target, k, foundIndex },
        };
    } else {
        yield {
            stepNumber: step,
            entities: makeBars(arr),
            edges: [],
            description: `Target ${target} is absent after ${comparisons} windowed comparisons.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { comparisons, target, k },
        };
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "In a k-sorted array each element is at most k positions from its sorted slot. For k=1 the algorithm steps two indices at a time and checks the three positions i-1, i, and i+1, which must contain the target if it is nearby.",
        invariants: [
            "Any occurrence of the target near index i lies in the checked window.",
            "Indices advance monotonically, so no position is revisited.",
        ],
        correctness:
            "Because no element moves more than k slots, a target whose sorted rank is near i must appear within k positions of i; checking that window at each step cannot miss it, and exhausting the array proves absence.",
        complexityRationale:
            "The scan advances two positions at a time and checks a constant window, so O(n) time overall and O(1) space.",
        uses: [
            "Searching almost sorted logs",
            "Teaching k-sorted array properties",
            "Simple cases before using a heap for larger k",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 6.2.1 (searching)",
            "LeetCode 581 style nearly sorted array problems",
        ],
        workedExample:
            "In [3,1,2,4,6,5] for target 5, check windows around indices 0, 2, and 4; the window at index 4 contains 5 at index 5 and the search returns 5.",
    },
    id: "nearly-sorted-array-search",
    name: "Nearly Sorted Array Search",
    category: "searching",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { array: [3, 1, 2, 4, 6, 5], target: 5, k: 1 },
    visualType: "array",
    run,
    pseudocode: [
        "start at i ← 0 knowing each element is within k slots",
        "build window W ← {i-1, i, i+1} clipped to [0, n-1] and compare every element with target",
        "if target is in W: return its index as the match",
        "advance i ← i+2 and repeat while i < n",
        "done: return found index or report target absent",
    ],
};

export default module;
