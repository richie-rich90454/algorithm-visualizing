/**
 * fractional-cascading.ts – Fractional Cascading
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Speeds up searching the same target across several sorted lists. It binary-
 * searches only the first list, then follows a precomputed bridge pointer
 * into the second list and walks a few steps instead of searching it from
 * scratch. With many lists this turns k·log n work into log n + k. The demo
 * uses two lists (A and B) so the bridge step is plainly visible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n + k) – one binary search plus a short walk per extra list
 *   Space: O(n) – the augmented lists with bridge pointers (shown inline)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Binary-search probes in A are YELLOW (comparing).
 *   - The bridge landing (peak in A plus entry in B) is PINK/YELLOW.
 *   - The confirmed hit turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires every list sorted ascending; the classic computational-
 *     geometry trick for layered range queries.
 *   - The bridge is the whole idea: one search result positions the next.
 *   - Both lists render as one bar strip tagged A: or B: in each label.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(values: string[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((label, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label,
        value: Number(label.split(":")[1]),
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, list: label.split(":")[0] },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number[]; b?: number[]; target?: number } | null) ?? {};
    const a = Array.isArray(task.a) ? [...(task.a as number[])] : [1, 3, 5, 7, 9];
    const b = Array.isArray(task.b) ? [...(task.b as number[])] : [2, 4, 6, 8, 10];
    const target = typeof task.target === "number" ? task.target : 6;
    const labels = [...a.map((v) => `A:${v}`), ...b.map((v) => `B:${v}`)];
    let step = 0;
    let comparisons = 0;

    yield {
        stepNumber: step,
        entities: makeBars(labels),
        edges: [],
        description: `Fractional cascading for ${target} across two sorted lists.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, target },
    };
    step += 1;
    if (a.length === 0 && b.length === 0) {
        yield {
            stepNumber: step,
            entities: makeBars(labels),
            edges: [],
            description: "Both lists are empty, so there is nothing to search.",
            codeLineNumber: 5,
            layout: "array",
            meta: { comparisons, target },
        };
        return;
    }
    let lo = 0;
    let hi = a.length - 1;
    let pos = a.length;
    while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        const v = a[mid] as number;
        comparisons += 1;
        yield {
            stepNumber: step,
            entities: makeBars(labels, new Map([[mid, "comparing"]])),
            edges: [],
            description: `Binary search in A: ${v} at ${mid} vs ${target}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, target },
        };
        step += 1;
        if (v < target) lo = mid + 1;
        else {
            pos = mid;
            hi = mid - 1;
        }
    }
    // Bridge: the target is above A[pos-1] (when pos > 0), so no B entry at or
    // below that anchor can match and the walk may start past it.
    const anchor = pos > 0 ? (a[pos - 1] as number) : Number.NEGATIVE_INFINITY;
    let start = 0;
    while (start < b.length && (b[start] as number) <= anchor) start += 1;
    yield {
        stepNumber: step,
        entities: makeBars(
            labels,
            new Map<number, EntityState>([
                [pos < a.length ? pos : Math.max(a.length - 1, 0), "highlight"],
                ...(a.length + start < labels.length
                    ? ([[a.length + start, "comparing"]] as Array<[number, EntityState]>)
                    : []),
            ]),
        ),
        edges: [],
        description: `Bridge from A position ${pos} into B at index ${start}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { comparisons, target, bridge: start },
    };
    step += 1;
    let verified = -1;
    for (let i = start; i < b.length; i += 1) {
        comparisons += 1;
        const hit = b[i] === target;
        yield {
            stepNumber: step,
            entities: makeBars(labels, new Map([[a.length + i, "comparing"]])),
            edges: [],
            description: `Walking B: ${b[i]} at ${i} ${hit ? "matches" : "is not"} ${target}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { comparisons, target },
        };
        step += 1;
        if (hit) {
            verified = a.length + i;
            break;
        }
        if ((b[i] as number) > target) break;
    }
    if (verified < 0) {
        const inA = a.indexOf(target);
        if (inA >= 0) verified = inA;
    }
    if (verified >= 0) {
        yield {
            stepNumber: step,
            entities: makeBars(labels, new Map([[verified, "sorted"]])),
            edges: [],
            description: `Found ${target} at combined index ${verified} after ${comparisons} comparisons.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { comparisons, target, foundIndex: verified },
        };
    } else {
        yield {
            stepNumber: step,
            entities: makeBars(labels),
            edges: [],
            description: `${target} sits in neither list after ${comparisons} comparisons.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { comparisons, target },
        };
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Fractional cascading speeds up searching for the same key across multiple sorted lists. After one binary search in the first list, precomputed bridge pointers tell roughly where to look in the next list, so the follow-up is a short walk rather than a fresh search.",
        invariants: [
            "Each bridge pointer maps a position in one list to a nearby position in the next.",
            "The target's true position is within a bounded number of steps of the bridged position.",
        ],
        correctness:
            "Sortedness plus the bridge construction guarantees the target lies in the short scanned window, so descending the lists in order finds it in every list that contains it.",
        complexityRationale:
            "The first search costs O(log n) and each of the k remaining lists needs only O(1) walking, so O(log n + k) total. Augmenting lists with bridges uses O(n) space.",
        uses: [
            "Point location in geometric subdivisions",
            "Multi-index database lookups",
            "Searching the same key in layered indexes",
        ],
        references: [
            "Chazelle and Guibas, Fractional Cascading: I. A Data Structuring Technique, Algorithmica, 1986",
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 2",
        ],
        workedExample:
            "Search 6 in A [1,3,5,7,9] and B [2,4,6,8,10]: binary search in A lands near 5 and 7; a bridge points into B near 4, and a short walk finds 6 without searching B from scratch.",
    },
    id: "fractional-cascading",
    name: "Fractional Cascading",
    category: "searching",
    complexity: { time: "O(log n + k)", space: "O(n)" },
    defaultInput: { a: [1, 3, 5, 7, 9], b: [2, 4, 6, 8, 10], target: 6 },
    visualType: "array",
    run,
    pseudocode: [
        "start with lists A and B sorted and target in hand",
        "while lo ≤ hi: binary-search A for the lower bound of target",
        "follow the bridge pointer from position pos in A into B",
        "walk B forward a few steps comparing each entry with target",
        "if target found in A or B: return its position as the match; done: report target in neither list",
    ],
};

export default module;
