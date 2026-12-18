/**
 * skip-graph.ts – Skip Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A skip graph is a skip list generalized to a family of linked lists. Every
 * key gets a random membership vector. Level 0 is one sorted list of all keys.
 * At level i the keys are partitioned into groups that share the first i bits
 * of their membership vector, and each group is its own sorted list. Because
 * level i-1 is the union of two level-i groups, dropping a level always widens
 * the list you can move in.
 *
 * Search starts at the smallest key and the highest level, moves right while
 * the next key is smaller than the target, then drops a level and repeats.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Search: O(log n) expected
 *   Space:  O(n log n) expected
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each row is a level, highest at the top, lowest at the bottom.
 *   - A key present at a level shows its value; "·" means it is not in that
 *     level's list.
 *   - The current position is YELLOW (comparing); the target is GREEN when
 *     found.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Level 0 contains every key.
 *   - Two keys share a level-i list exactly when their first i membership
 *     bits agree.
 *   - The search never moves past the target.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SkipGraphTask {
    keys?: number[];
    queries?: number[];
}

/** 32-bit integer mix used to derive deterministic membership bits. */
function mix32(value: number): number {
    let h = value | 0;
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    h ^= h >>> 16;
    return h >>> 0;
}

/**
 * The Skip Graph generator.
 *
 * @param input `{ keys, queries }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SkipGraphTask | null) ?? {};
    const keys = [...(task.keys ?? [12, 4, 19, 7, 30, 1, 25, 15])].sort((a, b) => a - b);
    const queries = task.queries ?? [7, 20, 1, 30, 99];
    const n = keys.length;
    const levels = Math.max(1, Math.ceil(Math.log2(Math.max(n, 2))));
    const membership = keys.map((key) => mix32(key) & ((1 << levels) - 1));

    // levelGroups[i][prefix] = indices at level i sharing the first i bits.
    const levelGroups: Array<Map<number, number[]>> = [];
    for (let level = 0; level <= levels; level += 1) {
        const groups = new Map<number, number[]>();
        for (let index = 0; index < n; index += 1) {
            const prefix = level === 0 ? 0 : (membership[index] ?? 0) >>> (levels - level);
            const group = groups.get(prefix) ?? [];
            group.push(index);
            groups.set(prefix, group);
        }
        levelGroups.push(groups);
    }

    let step = 0;
    const results: Array<[number, boolean]> = [];

    const makeCells = (
        target: number,
        current: number,
        level: number,
        found: boolean,
    ): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let row = 0; row <= levels; row += 1) {
            const displayLevel = levels - row;
            for (let col = 0; col < n; col += 1) {
                const prefix =
                    displayLevel === 0 ? 0 : (membership[col] ?? 0) >>> (levels - displayLevel);
                const present = (levelGroups[displayLevel]?.get(prefix) ?? []).includes(col);
                let state: EntityState = present ? "idle" : "unvisited";
                if (present && col === current && displayLevel === level) {
                    state = "comparing";
                }
                if (present && found && keys[col] === target) {
                    state = "sorted";
                }
                cells.push({
                    id: `sg-${row}-${col}`,
                    type: "cell",
                    label: present ? String(keys[col]) : "·",
                    value: present ? (keys[col] ?? 0) : -1,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, level: displayLevel, present },
                });
            }
        }
        return cells;
    };

    yield {
        stepNumber: step,
        entities: makeCells(queries[0] ?? 0, 0, levels, false),
        edges: [],
        description: `Skip graph over ${n} keys with ${levels + 1} levels.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, levels },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(queries[0] ?? 0, 0, levels, false),
        edges: [],
        description: `Membership vectors: [${keys.map((key, i) => `${key}:${(membership[i] ?? 0).toString(2)}`).join(", ")}].`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { n, levels },
    };
    step += 1;

    for (const target of queries) {
        let current = 0;
        let comparisons = 0;
        yield {
            stepNumber: step,
            entities: makeCells(target, current, levels, false),
            edges: [],
            description: `Query ${target}: start at the smallest key ${keys[current]} and the highest level ${levels}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { target, level: levels, currentKey: keys[current] ?? 0, comparisons },
        };
        step += 1;
        for (let level = levels; level >= 0; level -= 1) {
            const beforeComparisons = comparisons;
            const prefix = level === 0 ? 0 : (membership[current] ?? 0) >>> (levels - level);
            const group = levelGroups[level]?.get(prefix) ?? [];
            let position = group.indexOf(current);
            while (position + 1 < group.length && (keys[group[position + 1] ?? 0] ?? 0) < target) {
                comparisons += 1;
                position += 1;
                current = group[position] ?? 0;
            }
            yield {
                stepNumber: step,
                entities: makeCells(target, current, level, false),
                edges: [],
                description: `Level ${level}: at key ${keys[current]}, next is ${position + 1 < group.length ? keys[group[position + 1] ?? 0] : "none"}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: {
                    target,
                    level,
                    currentKey: keys[current] ?? 0,
                    comparisons,
                },
            };
            step += 1;
            if (comparisons > beforeComparisons) {
                yield {
                    stepNumber: step,
                    entities: makeCells(target, current, level, false),
                    edges: [],
                    description: `Moved right within level ${level} to key ${keys[current]}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { target, level, currentKey: keys[current] ?? 0, comparisons },
                };
                step += 1;
            }
        }
        const group0 = levelGroups[0]?.get(0) ?? [];
        const position = group0.indexOf(current);
        const found =
            keys[current] === target ||
            (position + 1 < group0.length && keys[group0[position + 1] ?? 0] === target);
        results.push([target, found]);
        yield {
            stepNumber: step,
            entities: makeCells(target, current, 0, found),
            edges: [],
            description: `Drop one level: the list only grows, now level 0.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { target, comparisons },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeCells(target, current, 0, found),
            edges: [],
            description: `At level 0 report whether the target is the next key: ${target} ${found ? "found" : "not present"}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { op: "result", target, found, comparisons },
        };
        step += 1;
    }

    const membershipRecord: Record<string, number> = {};
    keys.forEach((key, index) => {
        membershipRecord[key] = membership[index] ?? 0;
    });

    yield {
        stepNumber: step,
        entities: makeCells(queries[0] ?? 0, 0, 0, false),
        edges: [],
        description: `Done – ${results.filter(([, found]) => found).length} of ${queries.length} queries found.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { n, levels, membership: membershipRecord, results },
    };
}

/** The Skip Graph module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A skip list gives every key a tower of links, but all towers share one list per level. A skip graph instead gives every key a membership vector and splits each level into groups by a prefix of that vector. Dropping a level merges two groups, so a search can always widen its horizon as it descends.",
        invariants: [
            "Level 0 is a single sorted list of every key.",
            "At level i, two keys are in the same list exactly when their first i membership bits agree.",
            "Lists at level i-1 are the unions of pairs of lists at level i.",
            "Every search move goes to a key strictly smaller than the target.",
        ],
        correctness:
            "The search maintains that the current key is at most the target and that all keys to its left have been ruled out. Moving right at a level follows the sorted list, and dropping a level keeps the current key inside the merged list. At level 0 the whole key set is one sorted list, so the first key not smaller than the target is either the target or proves it absent. Hence the reported result is exact.",
        complexityRationale:
            "Membership bits are independent and uniform, so the expected size of the level-i list containing a key doubles as i decreases; the standard skip-graph analysis bounds the total right moves and drops by O(log n) expected. Storing every key at every level gives O(n log n) expected space.",
        uses: [
            "Peer-to-peer overlays and distributed hash tables",
            "Range queries in decentralized key-value stores",
            "Concurrent ordered indexes",
            "Fault-tolerant lookup structures",
        ],
        references: [
            'J. Aspnes and G. Shah, "Skip Graphs", ACM Transactions on Algorithms, 2007',
            'W. Pugh, "Skip Lists: A Probabilistic Alternative to Balanced Trees", Communications of the ACM, 1990',
        ],
        workedExample:
            "With keys 1, 4, 7, 12, 15, 19, 25, 30 and three membership bits, level 3 groups keys by all three bits, level 2 by two bits, and level 0 holds all eight. Searching 20 starts at key 1, moves right only while the next key is below 20, descends when blocked, and finishes just before 25: 20 is absent. Searching 19 stops exactly on 19.",
    },
    id: "skip-graph",
    name: "Skip Graph",
    category: "data-structures",
    complexity: { time: "O(log n) expected search", space: "O(n log n) expected" },
    defaultInput: {
        keys: [12, 4, 19, 7, 30, 1, 25, 15],
        queries: [7, 20, 1, 30, 99],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "assign each key a random membership vector of H bits",
        "level 0 is one sorted list; at level i group by the first i bits",
        "start the search at the smallest key and the highest level",
        "while a next key at this level is smaller than the target:",
        "  move right",
        "drop one level (the list only grows)",
        "at level 0 report whether the target is the next key",
    ],
};

export default module;
