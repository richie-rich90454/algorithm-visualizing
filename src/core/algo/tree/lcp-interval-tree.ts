/**
 * lcp-interval-tree.ts - LCP Interval Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The LCP interval tree is the suffix tree's structure expressed through the
 * suffix array and its longest-common-prefix array. An lcp-interval is a
 * maximal range of consecutive suffixes [i..j] that all share a prefix of
 * length l, where l is the minimum LCP inside the range and neither neighbor
 * shares that prefix. Intervals nest: a deeper interval lies inside a shallower
 * one, so they form a tree whose root is [0..n-1] at depth 0.
 *
 * The construction scans the LCP array once with a stack of open intervals.
 * When the LCP rises, a new interval is pushed; when it falls, every interval
 * deeper than the new value is closed at the previous suffix. A final pass
 * orders the closed intervals by range and attaches each one to the smallest
 * interval that contains it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for the parent pass; the suffix and LCP arrays are input
 *   Space: O(n) for the stack and the intervals
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The interval being opened or closed is YELLOW (comparing).
 *   - Closed intervals are GREEN (sorted).
 *   - Open intervals are GRAY (unvisited) until they close.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every interval's suffixes share the prefix of length equal to its LCP.
 *   - A parent has a strictly smaller LCP than each child.
 *   - The children of an interval partition its suffix range.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Task = { text?: string };

const DEFAULT_TEXT = "banana";

interface Interval {
    id: string;
    lcp: number;
    left: number;
    right: number;
    parent: string | null;
    children: string[];
}

interface Event {
    kind: "push" | "pop";
    id: string;
    at: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const text = task.text ?? DEFAULT_TEXT;
    const n = text.length;

    const suffixArray = Array.from({ length: n }, (_, index) => index).sort((a, b) => {
        const left = text.slice(a);
        const right = text.slice(b);
        return left < right ? -1 : left > right ? 1 : 0;
    });
    const lcp: number[] = [];
    for (let k = 0; k + 1 < n; k += 1) {
        const i = suffixArray[k] as number;
        const j = suffixArray[k + 1] as number;
        let m = 0;
        while (i + m < n && j + m < n && text[i + m] === text[j + m]) {
            m += 1;
        }
        lcp.push(m);
    }

    const intervals: Interval[] = [];
    const events: Event[] = [];
    let counter = 0;
    const byId = (id: string): Interval =>
        intervals.find((interval) => interval.id === id) as Interval;

    const create = (depth: number, left: number): string => {
        const id = `i${counter}`;
        counter += 1;
        intervals.push({ id, lcp: depth, left, right: left, parent: null, children: [] });
        return id;
    };

    const stack: Array<{ lcp: number; left: number; node: string }> = [];
    if (n > 0) {
        const root = create(0, 0);
        stack.push({ lcp: 0, left: 0, node: root });
        events.push({ kind: "push", id: root, at: -1 });

        for (let i = 1; i < n; i += 1) {
            const bound = lcp[i - 1] ?? 0;
            let bottom = i - 1;
            while (stack.length > 0 && (stack[stack.length - 1] as { lcp: number }).lcp > bound) {
                const top = stack.pop() as { lcp: number; left: number; node: string };
                byId(top.node).right = i - 1;
                events.push({ kind: "pop", id: top.node, at: i - 1 });
                bottom = top.left;
            }
            const depth = stack.length > 0 ? (stack[stack.length - 1] as { lcp: number }).lcp : 0;
            if (depth < bound) {
                const node = create(bound, bottom);
                stack.push({ lcp: bound, left: bottom, node });
                events.push({ kind: "push", id: node, at: -1 });
            }
        }
        while (stack.length > 0) {
            const top = stack.pop() as { lcp: number; left: number; node: string };
            byId(top.node).right = n - 1;
            events.push({ kind: "pop", id: top.node, at: n - 1 });
        }
    }

    // Attach each interval to the smallest interval that contains it.
    const sorted = [...intervals].sort(
        (a, b) => a.left - b.left || b.right - a.right || a.lcp - b.lcp,
    );
    const chain: Interval[] = [];
    for (const interval of sorted) {
        while (
            chain.length > 0 &&
            !(
                (chain[chain.length - 1] as Interval).left <= interval.left &&
                (chain[chain.length - 1] as Interval).right >= interval.right
            )
        ) {
            chain.pop();
        }
        const parent = chain.length > 0 ? (chain[chain.length - 1] as Interval) : null;
        interval.parent = parent ? parent.id : null;
        if (parent) {
            parent.children.push(interval.id);
        }
        chain.push(interval);
    }

    const opened = new Set<string>();
    const intervalsClosed = new Set<string>();
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        hot: string | null,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const visible = intervals.filter((interval) => opened.has(interval.id));
        const visibleSet = new Set(visible.map((interval) => interval.id));
        const nearestVisible = (interval: Interval): string | null => {
            let parent = interval.parent;
            while (parent !== null && !visibleSet.has(parent)) {
                parent = byId(parent).parent;
            }
            return parent;
        };
        const parentMap = new Map<string, string | null>();
        for (const interval of visible) {
            parentMap.set(interval.id, nearestVisible(interval));
        }
        const ids = visible.map((interval) => interval.id);
        return {
            stepNumber: step,
            entities: makeTreeNodes(parentMap, ids).map((entity) => {
                const id = entity.id.replace("node-", "");
                const interval = byId(id);
                const state: EntityState =
                    hot === id ? "comparing" : intervalsClosed.has(id) ? "sorted" : "unvisited";
                return {
                    ...entity,
                    label: `${interval.lcp}@${interval.left}-${intervalsClosed.has(id) ? interval.right : "?"}`,
                    state,
                };
            }),
            edges: makeTreeEdges(parentMap, ids),
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                text,
                suffixArray,
                lcp,
                intervalCount: opened.size,
                openIntervals: opened.size - intervalsClosed.size,
                ...extra,
            },
        };
    };

    yield snapshot(
        `Read "${text}" and build the suffix array [${suffixArray.join(", ")}] with LCP [${lcp.join(", ")}].`,
        0,
        null,
    );
    step += 1;

    if (n === 0) {
        yield snapshot("The empty string has no suffixes and no intervals.", 7, null);
        return;
    }

    yield snapshot("Scan the LCP array from left to right.", 2, null);
    step += 1;

    for (const event of events) {
        if (event.kind === "push") {
            opened.add(event.id);
            const interval = byId(event.id);
            const isRoot = interval.parent === null && interval.left === 0 && interval.lcp === 0;
            yield snapshot(
                isRoot
                    ? `Push the root interval 0@0-? covering every suffix.`
                    : `LCP rises to ${interval.lcp}: push interval ${interval.lcp}@${interval.left}-? .`,
                isRoot ? 1 : 3,
                event.id,
            );
            step += 1;
        } else {
            const interval = byId(event.id);
            yield snapshot(
                `LCP falls to ${interval.lcp} or the array ends: pop interval ${interval.id}.`,
                4,
                event.id,
            );
            step += 1;
            intervalsClosed.add(event.id);
            yield snapshot(
                `Close interval ${interval.lcp}@${interval.left}-${event.at} under its parent.`,
                5,
                event.id,
            );
            step += 1;
        }
    }

    const parents = intervals.map((interval) =>
        interval.parent === null
            ? -1
            : intervals.findIndex((candidate) => candidate.id === interval.parent),
    );
    yield snapshot(
        `${intervals.length} interval(s) grouped; the children of each one partition its suffix range.`,
        6,
        null,
    );
    step += 1;
    yield snapshot(
        `Done: ${intervals.length} interval(s); the root groups all ${n} suffixes and children refine shared prefixes.`,
        7,
        null,
        {
            lcps: intervals.map((interval) => interval.lcp),
            lefts: intervals.map((interval) => interval.left),
            rights: intervals.map((interval) => interval.right),
            parents,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Sort the suffixes and look at how much each neighbor pair shares. A run of suffixes that all share a prefix of length l is an interval, and intervals nest inside each other exactly like the internal nodes of a suffix tree. A single stack pass discovers all of them.",
        invariants: [
            "Open intervals on the stack have increasing LCP from bottom to top.",
            "Every suffix between an interval's endpoints shares its prefix.",
            "A closed interval is maximal: its neighbors share a shorter prefix.",
        ],
        correctness:
            "When the LCP drops below the depth of the top interval, no suffix to the right can still share that prefix, so the interval is maximal and its right endpoint is the previous suffix. Popping continues until the stack depth fits the new LCP, which preserves the nesting. When the LCP rises, the new interval starts at the left endpoint of the last closed interval, which is exactly where the shared prefix begins. Every interval is therefore pushed once and closed once at its true maximal range. Sorting the closed intervals by range and keeping the innermost enclosing interval gives the correct parent of each one.",
        complexityRationale:
            "The suffix array and LCP array are the input; given them, each index pushes at most one interval and each interval is popped once, so the stack work is O(n). Ordering the intervals for the parent pass is O(n log n) with a comparison sort, and the stack and interval records hold O(n) entries.",
        uses: [
            "Compressing suffix trees into cache-friendly arrays",
            "Finding maximal repeats and their occurrence ranges",
            "Enumerating the internal nodes of a suffix tree without building it",
        ],
        references: [
            "Abouelhoda, Kurtz, and Ohlebusch, Replacing suffix trees with enhanced suffix arrays, Journal of Discrete Algorithms, 2004",
            "Kasai et al., Linear-time longest-common-prefix computation in suffix arrays, CPM, 2001",
            "Gusfield, Algorithms on Strings, Trees, and Sequences, Cambridge University Press, 1997",
        ],
        workedExample:
            'For "banana" the suffix array is [5, 3, 1, 0, 4, 2] with LCP [1, 3, 0, 0, 2]. The interval 3@1-2 groups "ana" and "anana", 1@0-2 adds "a", 2@4-5 groups "na" and "nana", and the root 0@0-5 contains them all.',
    },
    id: "lcp-interval-tree",
    name: "LCP Interval Tree",
    category: "tree",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { text: DEFAULT_TEXT },
    visualType: "tree",
    run,
    pseudocode: [
        "build the suffix array and adjacent LCP values",
        "push the root interval at depth 0 covering every suffix",
        "scan the LCP array from left to right",
        "when the LCP rises above the current depth, push a new interval",
        "when it falls, pop every interval deeper than the new value",
        "close each popped interval at the previous suffix under its parent",
        "intervals group consecutive suffixes sharing that prefix",
        "done: the root covers all suffixes and children refine prefixes",
    ],
};

export default module;
