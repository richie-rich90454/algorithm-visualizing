/**
 * recursion-tree-method.ts - Solve T(n) = a T(n/b) + n with a recursion tree.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A recurrence describes the cost of a divide-and-conquer algorithm. Drawing
 * its recursion tree makes the cost visible: the root costs n, it has a
 * children of size n/b that together cost n, each of those has a children of
 * size n/b^2 that again cost n, and so on until the calls reach size one. The
 * total work is the sum of the per-level costs.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) when a = b; O(n) when a < b; O(n^(log_b a)) when a > b
 *   Space: O(n) for the tree and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The level being expanded is YELLOW (comparing).
 *   - Calls that reached size one are GREEN (sorted).
 *   - The final tree is all GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every level has a^level calls, each of size floor(n / b^level).
 *   - The level cost is calls times size, which is about n while a = b.
 *   - The recursion stops when a call size reaches one.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface Task {
    a?: number;
    b?: number;
    n?: number;
}

interface Call {
    id: string;
    level: number;
    size: number;
    parent: string | null;
}

const MAX_LEVELS = 6;

function clampInt(value: unknown, fallback: number, low: number, high: number): number {
    if (typeof value !== "number" || !Number.isFinite(value)) {
        return fallback;
    }
    return Math.min(high, Math.max(low, Math.floor(value)));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const a = clampInt(task.a, 2, 2, 4);
    const b = clampInt(task.b, 2, 2, 4);
    const n = clampInt(task.n, 8, 1, 64);

    const calls: Call[] = [];
    const levelCost: number[] = [];
    let size = n;
    let count = 1;
    for (let level = 0; level <= MAX_LEVELS; level += 1) {
        for (let index = 0; index < count; index += 1) {
            calls.push({
                id: `c-${level}-${index}`,
                level,
                size,
                parent: level === 0 ? null : `c-${level - 1}-${Math.floor(index / a)}`,
            });
        }
        levelCost.push(count * size);
        if (size <= 1) {
            break;
        }
        size = Math.max(1, Math.floor(size / b));
        count *= a;
    }
    const maxLevel = levelCost.length - 1;
    const total = levelCost.reduce((sum, cost) => sum + cost, 0);

    const parentMap = new Map<string, string | null>();
    const sizeOf = new Map<string, number>(calls.map((call) => [call.id, call.size]));
    const stateOf = new Map<string, EntityState>(calls.map((call) => [call.id, "unvisited"]));
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const visible = calls.filter((call) => parentMap.has(call.id)).map((call) => call.id);
        return {
            stepNumber: step,
            entities: makeTreeNodes(parentMap, visible).map((node) => ({
                ...node,
                label: `T(${sizeOf.get(node.label) ?? 0})`,
                state: stateOf.get(node.label) ?? "unvisited",
                metadata: { ...node.metadata, size: sizeOf.get(node.label) ?? 0 },
            })),
            edges: makeTreeEdges(parentMap, visible).map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
    };

    parentMap.set(calls[0]?.id ?? "c-0-0", null);
    stateOf.set(calls[0]?.id ?? "c-0-0", "comparing");

    yield snapshot(
        `Read a = ${a}, b = ${b}, n = ${n} for T(n) = ${a} T(n/${b}) + n.`,
        0,
        { a, b, n },
    );
    step += 1;

    yield snapshot(`The root call is T(${n}) at level 0.`, 1, { level: 0, size: n });
    step += 1;

    for (let level = 1; level <= maxLevel; level += 1) {
        for (const call of calls) {
            if (call.level !== level) {
                continue;
            }
            parentMap.set(call.id, call.parent);
        }
        for (const call of calls) {
            if (call.level === level - 1) {
                stateOf.set(call.id, "visited");
            } else if (call.level === level) {
                stateOf.set(call.id, "comparing");
            }
        }
        const levelCalls = calls.filter((call) => call.level === level);
        yield snapshot(
            `Level ${level}: expand each level ${level - 1} call into ${a} calls.`,
            2,
            { level, calls: levelCalls.length, size: levelCalls[0]?.size ?? 1 },
        );
        step += 1;
        if ((levelCalls[0]?.size ?? 1) <= 1) {
            for (const call of levelCalls) {
                stateOf.set(call.id, "sorted");
            }
            yield snapshot(`Calls at level ${level} have size one, so no branch expands further.`, 3, {
                level,
                stopped: levelCalls.length,
            });
            step += 1;
        }
    }

    for (let level = 0; level <= maxLevel; level += 1) {
        const levelCalls = calls.filter((call) => call.level === level);
        yield snapshot(
            `Level ${level} has ${levelCalls.length} calls of size ${levelCalls[0]?.size ?? 0}, costing ${levelCost[level]}.`,
            4,
            { level, calls: levelCalls.length, cost: levelCost[level] ?? 0 },
        );
        step += 1;
    }

    yield snapshot(`Adding the level costs gives ${levelCost.join(" + ")} = ${total}.`, 5, {
        total,
        levelCost: [...levelCost],
    });
    step += 1;

    for (const call of calls) {
        stateOf.set(call.id, "sorted");
    }
    yield snapshot(`The recursion tree has height ${maxLevel} and total work ${total}.`, 6, {
        total,
        height: maxLevel,
        levels: maxLevel + 1,
    });
}

const module: AlgorithmModule = {
    id: "recursion-tree-method",
    name: "Recursion Tree Method",
    category: "tree",
    complexity: { time: "O(n log n) when a = b", space: "O(n)" },
    defaultInput: { a: 2, b: 2, n: 8 },
    visualType: "tree",
    run,
    pseudocode: [
        "read a, b, n for the recurrence T(n) = a T(n/b) + n",
        "place the root call T(n) at level zero",
        "expand each call of size m into a calls of size m/b",
        "stop expanding a branch when its size reaches one",
        "sum the per-call cost m across each level",
        "add the level sums to get the total work",
        "return the total and the tree height",
    ],
    education: {
        intuition:
            "Each level of the recursion tree represents one round of splitting. A call of size m does m units of work and hands a smaller problems of size m/b to the next level. Adding the work of every level gives the total running time.",
        invariants: [
            "Every call at level L has size floor(n / b^L).",
            "Level L contains exactly a^L calls.",
            "The level cost is the number of calls times the size of each call.",
        ],
        correctness:
            "The recurrence says a call of size m costs m plus the cost of a calls of size m/b. Expanding that equation level by level produces exactly the tree the algorithm builds, and its leaves are calls of size one. Summing the cost of every node therefore counts every unit of work exactly once, so the total equals T(n). Truncating a level with the floor operation can only lower the sum, which is why the bound is asymptotic.",
        complexityRationale:
            "While a equals b every level costs about n and there are about log_b n levels, giving O(n log n). When a is smaller than b the level costs shrink geometrically and the total is O(n). When a is larger than b the last level dominates and the total is O(n^(log_b a)). The tree has O(n) nodes for the displayed values.",
        uses: [
            "Deriving closed forms for divide-and-conquer recurrences",
            "Checking a guess before applying the master theorem",
            "Explaining why mergesort costs O(n log n)",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 4 (recurrences)",
            "Knuth, The Art of Computer Programming, Volume 1, Section 1.2.11.2",
        ],
        workedExample:
            "For T(n) = 2 T(n/2) + n with n = 8, the levels have costs 8, 8, 8, and 8: one call of size 8, two of size 4, four of size 2, and eight of size 1. Four levels of cost 8 give 32 = 8 log2 8, which is the O(n log n) answer.",
    },
};

export default module;
