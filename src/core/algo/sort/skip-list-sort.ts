/**
 * skip-list-sort.ts – Skip List Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A skip list is a linked list with several express lanes stacked on top of it.
 * Every value appears on the bottom lane, and a deterministic pseudo-random
 * level decides how many higher lanes also carry it. Inserting a value starts at
 * the top lane, moves right while the next value is smaller, then drops a lane
 * and repeats. The bottom lane is therefore always the fully sorted list, so
 * sorting is just inserting everything and reading lane zero.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) expected – about one comparison per lane per insert
 *   Space: O(n) expected – each value carries a geometric number of links
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars are the bottom lane, which stays sorted at all times.
 *   - The value compared on the current lane is YELLOW (comparing).
 *   - A freshly inserted value flashes RED (swapped).
 *   - The final lane is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The level generator is a pure hash of value and insertion index, so the
 *     run is deterministic and repeatable.
 *   - Search, insertion, and deletion are expected logarithmic.
 *   - A natural alternative to balanced trees for ordered maps.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface SkipNode {
    value: number;
    seq: number;
    forward: Array<SkipNode | null>;
}

/** Build the array of bar entities for a frame. */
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

/**
 * Deterministic level for a value: a mixed hash is read one bit at a time until
 * a set bit or the cap is reached.
 */
function levelOf(value: number, seq: number, maxLevel: number): number {
    let h = Math.imul(value + 0x9e3779b9, 2654435761) ^ Math.imul(seq + 1, 40503);
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h = (h ^ (h >>> 16)) >>> 0;
    let level = 1;
    while (level < maxLevel && (h & 1) === 0) {
        level += 1;
        h >>>= 1;
    }
    return level;
}

/**
 * The Skip List Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [5, 1, 4, 2, 6, 3];
    const n = arr.length;
    const maxLevel = Math.max(1, Math.ceil(Math.log2(n + 1)));
    const head: SkipNode = {
        value: -Infinity,
        seq: -1,
        forward: new Array<SkipNode | null>(maxLevel).fill(null),
    };
    const bottomNodes: SkipNode[] = [];
    let step = 0;
    let comparisons = 0;
    let insertions = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const bottom = bottomNodes.map((node) => node.value);
        return {
            stepNumber: step++,
            entities: makeBars(bottom, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { comparisons, insertions, size: bottom.length, ...extra },
        };
    };

    const rankOf = (node: SkipNode | null): number => (node ? bottomNodes.indexOf(node) : -1);

    // Line 0: an empty skip list.
    yield frame(0, `Empty skip list with ${maxLevel} level(s); insert ${n} value(s).`);

    for (let seq = 0; seq < arr.length; seq += 1) {
        const value = arr[seq] as number;
        // Line 1: start the search at the top lane.
        yield frame(1, `Insert ${value}: start at the top level ${maxLevel - 1}.`, new Map(), {
            value,
        });
        let current = head;
        const update: SkipNode[] = new Array<SkipNode>(maxLevel).fill(head);

        for (let level = maxLevel - 1; level >= 0; level -= 1) {
            // Line 2: move right while the next node is smaller.
            while (true) {
                const next = current.forward[level] ?? null;
                comparisons += 1;
                const canMove = next !== null && next.value < value;
                const focus = canMove ? rankOf(next) : rankOf(current);
                yield frame(
                    2,
                    `Level ${level}: next is ${next ? next.value : "end"}; ${canMove ? "it is smaller, move right" : "stop and drop a level"}.`,
                    new Map([[focus, "comparing"]]),
                    { value, level, next: next ? next.value : "end" },
                );
                if (!canMove) {
                    break;
                }
                current = next as SkipNode;
            }
            update[level] = current;
            // Line 3: drop down one lane.
            if (level > 0) {
                yield frame(
                    3,
                    `Drop from level ${level} to ${level - 1} at bottom position ${rankOf(current)}.`,
                    new Map([[rankOf(current), "highlight"]]),
                    { value, level: level - 1 },
                );
            }
        }

        // Line 4: splice the new node into every lane up to its level.
        const nodeLevel = levelOf(value, seq, maxLevel);
        const node: SkipNode = {
            value,
            seq,
            forward: new Array<SkipNode | null>(nodeLevel).fill(null),
        };
        for (let level = 0; level < nodeLevel; level += 1) {
            const prev = update[level] as SkipNode;
            node.forward[level] = prev.forward[level] ?? null;
            prev.forward[level] = node;
        }

        let position = 0;
        while (position < bottomNodes.length) {
            const other = bottomNodes[position] as SkipNode;
            if (other.value > value || (other.value === value && other.seq > seq)) {
                break;
            }
            position += 1;
        }
        bottomNodes.splice(position, 0, node);
        insertions += 1;
        yield frame(
            4,
            `Insert ${value} with level ${nodeLevel} at bottom position ${position}.`,
            new Map([[position, "swapped"]]),
            { value, level: nodeLevel, index: position },
        );

        // Line 5: the bottom lane still contains every value in order.
        yield frame(
            5,
            `Bottom level holds ${bottomNodes.length} value(s) in sorted order.`,
            new Map([[position, "sorted"]]),
            { value },
        );
    }

    // Line 6: read the bottom lane.
    const chains: number[][] = [];
    for (let level = 0; level < maxLevel; level += 1) {
        const chain: number[] = [];
        let node = head.forward[level] ?? null;
        while (node) {
            chain.push(node.value);
            node = node.forward[level] ?? null;
        }
        chains.push(chain);
    }
    const sorted = bottomNodes.map((node) => node.value);
    yield frame(
        6,
        `Done: ${sorted.join(", ")} is sorted in ${comparisons} comparisons.`,
        new Map(sorted.map((_, index) => [index, "sorted" as EntityState])),
        { chains, sorted },
    );
}

/** The Skip List Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Build a linked list with express lanes. Inserting a value walks the top lane, drops down when the next value is too large, and splices the value into every lane up to its random level. The bottom lane ends up sorted.",
        invariants: [
            "Every value appears on the bottom lane exactly once.",
            "Each lane is sorted and is a subsequence of the lane below it.",
            "A node of level k appears on lanes 0 through k-1.",
        ],
        correctness:
            "Insertion preserves the order of every lane because the value is spliced after the last smaller node found while descending. Since the bottom lane contains all values and is ordered, traversing it produces the sorted sequence.",
        complexityRationale:
            "With geometrically distributed levels the expected height is O(log n), and each insertion visits O(log n) nodes across the lanes, for O(n log n) expected total time. The expected number of links per value is constant, giving O(n) expected space.",
        uses: [
            "Ordered maps and sets with simple concurrent variants",
            "Teaching probabilistic balancing without rotations",
            "Range queries over a sorted sequence",
        ],
        references: [
            "Pugh, Skip Lists: A Probabilistic Alternative to Balanced Trees, Communications of the ACM, 1990",
            "Goodrich and Tamassia, Data Structures and Algorithms in Java, Chapter 10",
        ],
        workedExample:
            "Insert [5, 1, 4]. After 5 the bottom lane is [5]. Inserting 1 walks right, sees 5 is larger, and splices 1 before it: [1, 5]. Inserting 4 stops between 1 and 5: [1, 4, 5].",
    },
    id: "skip-list-sort",
    name: "Skip List Sort",
    category: "sorting",
    complexity: { time: "O(n log n) expected", space: "O(n) expected" },
    defaultInput: [5, 1, 4, 2, 6, 3],
    visualType: "array",
    run,
    pseudocode: [
        "start with an empty skip list of maxLevel lanes",
        "for each value x: begin at the head of the top lane",
        "while the next node on this lane is smaller than x: move right",
        "drop down one lane and repeat until lane 0 is reached",
        "splice x into every lane up to its deterministic level",
        "the bottom lane always holds every value in sorted order",
        "done: read the bottom lane left to right for the sorted array",
    ],
};

export default module;
