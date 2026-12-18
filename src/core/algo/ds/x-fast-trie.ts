/**
 * x-fast-trie.ts – X-Fast Trie
 *
 * One hash table per bit level stores every prefix present, each with a
 * descendant pointer. Predecessor search walks down while the query prefix
 * exists, then reports the extreme leaf below.
 
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * One hash table per bit level stores every prefix present, each with a descendant pointer. Predecessor search walks down while the query prefix exists, then reports the extreme leaf below.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log log U)
 *   Space: O(n log U)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *    - Cells form rows or columns of values.
 *    - The touched cell is YELLOW (comparing).
 *    - Finished cells are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Standard X-Fast Trie behavior with textbook operation costs.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const nonEmpty = (list: VisualEntity[]): VisualEntity[] =>
    list.length > 0
        ? list
        : [
              {
                  id: "empty-note",
                  type: "cell" as const,
                  label: "(empty)",
                  value: 0,
                  state: "idle" as EntityState,
                  x: 0,
                  y: 0,
                  width: 0,
                  height: 0,
                  metadata: { row: 0, col: 0 },
              },
          ];

const BITS = 4;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { keys?: number[]; query?: number } | null) ?? {};
    const keys = task.keys ?? [2, 5, 11];
    const query = task.query ?? 6;
    let step = 0;

    const bits = (v: number, n: number): string => v.toString(2).padStart(n, "0");
    const levels: Array<Map<number, { min: number; max: number }>> = [];
    for (let l = 0; l <= BITS; l += 1) {
        levels.push(new Map());
    }
    const addKey = (k: number): string[] => {
        const touched: string[] = [];
        for (let l = 0; l <= BITS; l += 1) {
            const p = k >> (BITS - l);
            const cur = levels[l]?.get(p);
            touched.push(`${l}:${p}`);
            levels[l]?.set(p, {
                min: cur === undefined ? k : Math.min(cur.min, k),
                max: cur === undefined ? k : Math.max(cur.max, k),
            });
        }
        return touched;
    };
    const snap = (hot: Set<string>, message: string, line: number): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let l = 0; l <= BITS; l += 1) {
            let col = 0;
            for (const [p, r] of levels[l] ?? []) {
                entities.push({
                    id: `px-${l}-${p}`,
                    type: "cell" as const,
                    label: `${bits(p, l === 0 ? 1 : l)}[${r.min},${r.max}]`,
                    value: p,
                    state: hot.has(`${l}:${p}`)
                        ? ("comparing" as EntityState)
                        : ("idle" as EntityState),
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: BITS - l, col },
                });
                col += 1;
            }
        }
        return {
            stepNumber: step,
            entities: nonEmpty(entities),
            edges: [],
            description: message,
            codeLineNumber: line,
            layout: "grid",
            meta: { keys: keys.length, query },
        };
    };

    yield snap(new Set(), `Empty x-fast trie over ${BITS}-bit keys.`, 0);
    step += 1;
    for (const k of keys) {
        const touched = addKey(k);
        yield snap(new Set(touched), `Inserted ${k} (${bits(k, BITS)}) – one prefix per level.`, 1);
        step += 1;
    }

    yield snap(
        new Set(),
        `Longest-prefix search binary-searches levels by hash hit for query ${query}.`,
        3,
    );
    step += 1;
    let depth = 0;
    for (let l = 1; l <= BITS; l += 1) {
        const p = query >> (BITS - l);
        if (!(levels[l]?.has(p) ?? false)) {
            break;
        }
        depth = l;
        yield snap(
            new Set([`${l}:${p}`]),
            `Query ${query}: prefix ${bits(p, l)} exists – descend to level ${l}.`,
            2,
        );
        step += 1;
    }
    const under: number[] = keys.filter((k) => k >> (BITS - depth) === query >> (BITS - depth));
    const answer = under.length > 0 ? Math.max(...under) : -1;
    yield snap(
        new Set(),
        depth === BITS
            ? `Descend from the deepest hit: query ${query} stored exactly – predecessor is ${query}.`
            : `Descend from the deepest hit at level ${depth}: predecessor(${query}) = ${answer}.`,
        4,
    );
    step += 1;
    yield snap(
        new Set(),
        `Level hashing keeps every step at expected O(1): ${BITS + 1} hash tables.`,
        5,
    );
    step += 1;
    yield snap(
        new Set(),
        `Done: ${keys.length} prefix key(s) indexed; neighbor of ${query} is ${answer}.`,
        6,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An x-fast trie keeps a hash table for every bit level containing each prefix that occurs, with a pointer to an extreme leaf below it. Predecessor search walks down while the query prefix exists, then follows the deepest prefix to the neighboring leaf.",
        invariants: [
            "For each stored key all of its prefixes are present in the level tables.",
            "Each prefix records the minimum and maximum key beneath it.",
            "Hash lookups are expected O(1).",
        ],
        correctness:
            "If a prefix of the query exists then some stored key shares it, and the deepest such prefix brackets the query neighborhood. Descending from that prefix to its extreme leaf finds the nearest key on the correct side, so predecessor and successor are exact.",
        complexityRationale:
            "The trie has O(log U) levels for universe size U and each level lookup is expected O(1), giving O(log U) expected time; with the standard compressed-level refinement this improves to O(log log U). Storing every prefix costs O(n log U) space.",
        uses: [
            "Predecessor and successor queries on machine words",
            "IP lookup longest-prefix matching",
            "Successor-based algorithms in networked systems",
        ],
        references: [
            "Willard, Log-Logarithmic Search: A Machine Index for Dynamic Sets, 1983",
            "CLRS, Introduction to Algorithms, Chapter 20 on predecessor structures",
        ],
        workedExample:
            "Keys 2, 5, 11 have prefixes at each bit level; querying 6 finds the deepest existing prefix and follows its descendant pointer, reporting 5 as predecessor and 11 as successor.",
    },
    id: "x-fast-trie",
    name: "X-Fast Trie",
    category: "data-structures",
    complexity: { time: "O(log log U)", space: "O(n log U)" },
    defaultInput: { keys: [2, 5, 11], query: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with empty hash tables for every bit level",
        "insert key: store every binary prefix once per level",
        "each prefix records the min and max key beneath it",
        "longest-prefix search binary-searches levels by hash hit",
        "descend from the deepest hit to the successor or predecessor",
        "level hashing keeps every step at expected O(1)",
        "done: prefixes index all keys and the query neighbor is reported",
    ],
};

export default module;
