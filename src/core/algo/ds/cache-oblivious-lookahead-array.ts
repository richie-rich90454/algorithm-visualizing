/**
 * cache-oblivious-lookahead-array.ts – Cache-Oblivious Lookahead Array (COLA)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A COLA stores a dynamic set as a collection of sorted arrays whose sizes
 * are powers of two. Level i is either empty or a sorted run of exactly 2^i
 * items, so the levels mirror the binary representation of the set size.
 * Inserting x puts it in level 0; whenever a level is already occupied, the
 * two runs are merged and pushed one level up, exactly like carrying in a
 * binary counter. A lookup binary-searches every nonempty level.
 *
 * The structure has no explicit cache parameters, yet its level-by-level
 * merging is naturally cache friendly: a run is always scanned sequentially
 * and merged runs double in size, so total merge work per insert is
 * O(log n) amortized and the access pattern is oblivious to the cache size.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert: O(log² n) amortized moves (O(log n) merges of doubling size)
 *   Search: O(log² n) – binary search in each of O(log n) levels
 *   Space:  O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each level is a row of cells; a header cell names the level.
 *   - The run being merged or probed is COMPARING (yellow).
 *   - The freshly merged run is ACTIVE (blue) until it settles.
 *   - A found item is SORTED (green).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Level i is sorted and has size 0 or 2^i.
 *   - The union of the levels is exactly the inserted multiset.
 *   - Merging is stable, so equal values keep their insertion order.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Maximum number of levels shown (level i holds 2^i items). */
const MAX_LEVELS = 6;

/**
 * Merge two sorted arrays into one sorted array.
 *
 * @param left The first sorted run.
 * @param right The second sorted run.
 * @returns A sorted run holding every element of both.
 */
function mergeRuns(left: number[], right: number[]): number[] {
    const merged: number[] = [];
    let i = 0;
    let j = 0;
    while (i < left.length && j < right.length) {
        if ((left[i] ?? 0) <= (right[j] ?? 0)) {
            merged.push(left[i] ?? 0);
            i += 1;
        } else {
            merged.push(right[j] ?? 0);
            j += 1;
        }
    }
    while (i < left.length) {
        merged.push(left[i] ?? 0);
        i += 1;
    }
    while (j < right.length) {
        merged.push(right[j] ?? 0);
        j += 1;
    }
    return merged;
}

/**
 * The COLA generator.
 *
 * @param input `{ values, query }` – the values to insert and the value to find.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[]; query?: number } | null) ?? {};
    const values = task.values ?? [5, 1, 9, 3, 7, 2, 8, 6, 4];
    const query = task.query ?? 7;

    const levels: number[][] = Array.from({ length: MAX_LEVELS }, () => []);
    let carry: number[] = [];

    let step = 0;
    let comparisons = 0;
    let found = false;

    interface Highlight {
        source?: number;
        target?: number;
        probe?: [number, number];
        hit?: [number, number];
        carry?: boolean;
    }

    const buildEntities = (highlight: Highlight): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        levels.forEach((level, levelIndex) => {
            entities.push({
                id: `level-${levelIndex}`,
                type: "cell",
                label: `L${levelIndex}`,
                value: `L${levelIndex}`,
                state: "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: levelIndex, col: 0, level: levelIndex, header: true },
            });
            level.forEach((value, itemIndex) => {
                let state: EntityState = "idle";
                if (highlight.source === levelIndex) state = "comparing";
                if (highlight.target === levelIndex) state = "active";
                if (highlight.probe?.[0] === levelIndex && highlight.probe[1] === itemIndex) {
                    state = "comparing";
                }
                if (highlight.hit?.[0] === levelIndex && highlight.hit[1] === itemIndex) {
                    state = "sorted";
                }
                entities.push({
                    id: `L${levelIndex}-${itemIndex}`,
                    type: "cell",
                    label: String(value),
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: levelIndex, col: itemIndex + 1, level: levelIndex },
                });
            });
        });
        if (highlight.carry) {
            carry.forEach((value, itemIndex) => {
                entities.push({
                    id: `carry-${itemIndex}`,
                    type: "cell",
                    label: String(value),
                    value,
                    state: "active",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: levels.length, col: itemIndex + 1, carry: true },
                });
            });
        }
        return entities;
    };

    const frame = (description: string, line: number, highlight: Highlight): VisualFrame => {
        const current = step;
        step += 1;
        return {
            stepNumber: current,
            entities: buildEntities(highlight),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                size: levels.reduce((sum, level) => sum + level.length, 0),
                nonEmptyLevels: levels.filter((level) => level.length > 0).length,
                comparisons,
                found,
            },
        };
    };

    yield frame("Empty COLA: every level is empty, ready for insertions.", 0, {});

    for (const value of values) {
        carry = [value];
        let level = 0;
        yield frame(`Insert ${value}: the carry starts as the one-item run [${value}].`, 1, {
            carry: true,
        });

        while (levels[level] !== undefined && (levels[level]?.length ?? 0) > 0) {
            const occupied = levels[level] ?? [];
            yield frame(
                `Level ${level} is occupied by ${occupied.length} items – merge it with the carry of ${carry.length}.`,
                2,
                { source: level, carry: true },
            );

            carry = mergeRuns(occupied, carry);
            yield frame(
                `Merged run of ${carry.length} items is ready to move up.`,
                3,
                { source: level, carry: true },
            );

            levels[level] = [];
            yield frame(`Cleared level ${level}; the carry targets level ${level + 1}.`, 4, {
                target: level + 1,
                carry: true,
            });
            level += 1;
        }

        if (levels[level] === undefined) {
            levels.push([]);
        }
        levels[level] = carry;
        yield frame(`Placed the ${carry.length}-item run at level ${level}.`, 5, {
            target: level,
        });
        carry = [];
    }

    yield frame(
        `All ${values.length} values inserted across ${levels.filter((l) => l.length > 0).length} levels; searching for ${query}.`,
        6,
        {},
    );

    for (let levelIndex = levels.length - 1; levelIndex >= 0; levelIndex -= 1) {
        const level = levels[levelIndex] ?? [];
        if (level.length === 0) {
            continue;
        }
        let low = 0;
        let high = level.length - 1;
        while (low <= high) {
            const mid = Math.floor((low + high) / 2);
            const probe = level[mid] ?? 0;
            comparisons += 1;
            yield frame(
                `Level ${levelIndex}: compare ${query} with ${probe} at position ${mid}.`,
                6,
                { probe: [levelIndex, mid] },
            );
            if (probe === query) {
                found = true;
                yield frame(`Found ${query} in level ${levelIndex} at position ${mid}.`, 7, {
                    hit: [levelIndex, mid],
                });
                break;
            }
            if (probe < query) {
                low = mid + 1;
            } else {
                high = mid - 1;
            }
        }
        if (found) {
            break;
        }
    }

    yield frame(
        found
            ? `Search complete: ${query} is present after ${comparisons} comparisons.`
            : `Search complete: ${query} is absent after ${comparisons} comparisons.`,
        8,
        {},
    );
}

/** The COLA module, registered with the engine. */
const module: AlgorithmModule = {
    id: "cache-oblivious-lookahead-array",
    name: "Cache-Oblivious Lookahead Array",
    category: "data-structures",
    complexity: { time: "O(log² n) per op", space: "O(n)" },
    defaultInput: { values: [5, 1, 9, 3, 7, 2, 8, 6, 4], query: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with empty levels; level i holds at most 2^i sorted items",
        "insert x: set the carry to the one-item run [x]",
        "while the level for the carry is occupied:",
        "merge the occupied run and the carry",
        "empty that level and move the carry up",
        "place the carry in the first empty level",
        "search x: binary search every nonempty level",
        "stop as soon as a level returns x",
        "done: levels hold every inserted value in sorted order",
    ],
    education: {
        intuition:
            "A COLA is a binary counter made of sorted arrays. Each insert carries a run upward while the next level is full, and each carry merges two runs of equal size. Searching touches one binary search per occupied level. The layout never mentions cache lines, yet the sequential scans and doubling merges make it efficient on any memory hierarchy.",
        invariants: [
            "Level i is sorted and has size 0 or exactly 2^i.",
            "The multiset union of all levels is exactly the inserted values.",
            "After an insert, the binary representation of the size determines which levels are occupied.",
        ],
        correctness:
            "Insertion is the carry rule of binary addition: if level 0 is occupied, merging it with the carry produces a sorted run twice as large, which is placed one level up. By induction on the number of inserts, the union of the levels never changes and each level stays sorted with a power-of-two size. A lookup examines every occupied level, so it finds a value exactly when the value was inserted.",
        complexityRationale:
            "A run of size 2^j is moved at most once per 2^j inserts, so an insert moves O(log n) elements amortized across all levels, and a merge of a size-s run costs O(s). Searching binary-searches O(log n) levels at O(log n) each, giving O(log² n); merging is sequential and needs O(n) space in total.",
        uses: [
            "Cache-oblivious dictionaries and priority queues",
            "Write-optimized indexes where batched merges beat random writes",
            "Teaching the connection between binary counters and data structures",
        ],
        references: [
            "M. Bender, E. Demaine, M. Farach-Colton, \"Cache-Oblivious B-Trees\", SIAM Journal on Computing, 2005",
            "M. Frigo, C. Leiserson, H. Prokop, S. Ramachandran, \"Cache-Oblivious Algorithms\", FOCS 1999",
        ],
        workedExample:
            "Inserting 5, 1, 9, 3 gives: {5} at level 0; then merge to level 1 = {1,5}; then {9} at level 0; inserting 3 merges level 0 {3} with {9} into level 1, then {3,9} with {1,5} into level 2 = {1,3,5,9}. The size 4 is 100 in binary, matching the single occupied level 2.",
    },
};

export default module;
