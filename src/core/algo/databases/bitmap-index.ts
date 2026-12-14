/**
 * bitmap-index.ts - Bitmap Index
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A bitmap index stores, for every distinct value of an attribute, one bit per
 * row: the bit is one exactly when that row carries the value. A query that
 * asks for rows with several conditions becomes bitwise arithmetic. Equality
 * on one value is one bitmap, AND combines conditions that must all hold, OR
 * combines alternatives, and a population count turns the final bitmap back
 * into a row count before the matching rows are fetched.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * a) to build for n rows and a attributes, O(k * n / word) per query
 *   Space: O(k * n) bits for k distinct values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per bitmap (an attribute value), plus a result row.
 *   - One column per record; a cell holds the bit.
 *   - The record being indexed is YELLOW; set bits are BLUE.
 *   - The result row is PURPLE and matching rows turn GREEN at the end.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Record2 {
    color: string;
    shape: string;
}

interface Query {
    all?: string[];
    any?: string[];
}

interface Task {
    records?: Record2[];
    query?: Query;
}

const DEFAULT_RECORDS: Record2[] = [
    { color: "red", shape: "circle" },
    { color: "blue", shape: "square" },
    { color: "red", shape: "square" },
    { color: "green", shape: "circle" },
    { color: "red", shape: "circle" },
    { color: "blue", shape: "circle" },
    { color: "green", shape: "square" },
];

const DEFAULT_QUERY: Query = { all: ["color=red"], any: ["shape=circle"] };

function keysOf(record: Record2): string[] {
    return [`color=${record.color}`, `shape=${record.shape}`];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const records = Array.isArray(task.records) && task.records.length > 0 ? task.records : DEFAULT_RECORDS;
    const query = task.query ?? DEFAULT_QUERY;
    const required = Array.isArray(query.all) ? query.all.filter((entry) => typeof entry === "string") : [];
    const optional = Array.isArray(query.any) ? query.any.filter((entry) => typeof entry === "string") : [];
    const n = records.length;

    const keys = [...new Set(records.flatMap(keysOf))].sort();
    const rows = [...keys, "result"];
    const resultRow = keys.length;
    const bitmaps = new Map<string, boolean[]>(keys.map((key) => [key, new Array<boolean>(n).fill(false)]));
    let result: boolean[] = new Array<boolean>(n).fill(true);
    let activeRow = -1;
    let activeCol = -1;
    let matches: number[] = [];
    let step = 0;

    const bitsOf = (row: number): boolean[] =>
        rows[row] === "result" ? result : (bitmaps.get(rows[row] as string) ?? []);

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        rows.forEach((key, row) => {
            const bits = bitsOf(row);
            for (let col = 0; col < n; col += 1) {
                const on = bits[col] ?? false;
                let state: EntityState = on ? "active" : "idle";
                if (row === resultRow) state = on ? "highlight" : "idle";
                if (col === activeCol && (activeRow < 0 || row === activeRow)) state = "comparing";
                if (row === resultRow && matches.includes(col)) state = "sorted";
                entities.push({
                    id: `bit-${row}-${col}`,
                    type: "cell" as const,
                    label: on ? "1" : "0",
                    value: on ? 1 : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, key, bit: on ? 1 : 0 },
                });
            }
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: rows.length,
                cols: n,
                keys,
                bitmaps: Object.fromEntries(
                    [...bitmaps].map(([key, bits]) => [key, bits.map((bit) => (bit ? 1 : 0)).join("")]),
                ),
                result: result.map((bit) => (bit ? 1 : 0)).join(""),
                setBits: result.filter(Boolean).length,
                matches,
                ...extra,
            },
        };
    };

    yield frame(`${n} record(s) over ${keys.length} distinct attribute value(s); allocate one bitmap per value.`, 0);

    for (let index = 0; index < n; index += 1) {
        const record = records[index] as Record2;
        activeRow = -1;
        activeCol = index;
        for (const key of keysOf(record)) {
            (bitmaps.get(key) as boolean[])[index] = true;
        }
        yield frame(`Record ${index} (${keysOf(record).join(", ")}): set bit ${index} in each of its bitmaps.`, 1, {
            record: index,
        });
    }
    activeCol = -1;

    yield frame(
        `Query requires [${required.join(", ") || "nothing"}] and accepts any of [${optional.join(", ") || "nothing"}].`,
        2,
    );

    for (const key of required) {
        const bits = bitmaps.get(key) ?? new Array<boolean>(n).fill(false);
        activeRow = rows.indexOf(key);
        result = result.map((bit, index) => bit && (bits[index] ?? false));
        yield frame(`AND the "${key}" bitmap into the result: ${result.filter(Boolean).length} row(s) remain.`, 3, {
            operand: key,
        });
    }

    if (optional.length > 0) {
        const union = new Array<boolean>(n).fill(false);
        for (const key of optional) {
            const bits = bitmaps.get(key) ?? new Array<boolean>(n).fill(false);
            activeRow = rows.indexOf(key);
            for (let index = 0; index < n; index += 1) {
                union[index] = (union[index] ?? false) || (bits[index] ?? false);
            }
            yield frame(
                `OR the "${key}" bitmap into the alternative set: ${union.filter(Boolean).length} row(s).`,
                4,
                { operand: key },
            );
        }
        result = result.map((bit, index) => bit && (union[index] ?? false));
    } else {
        yield frame("No alternative values, so the alternative set is every row.", 4);
    }
    activeRow = -1;

    const count = result.filter(Boolean).length;
    yield frame(`Popcount the result bitmap: ${count} matching row(s).`, 5, { setBits: count });

    matches = result.map((bit, index) => (bit ? index : -1)).filter((index) => index >= 0);
    yield frame(`Fetch rows [${matches.join(", ")}] and confirm them against a full row scan.`, 6, {
        matches,
    });
}

const module: AlgorithmModule = {
    id: "bitmap-index",
    name: "Bitmap Index",
    category: "databases",
    complexity: { time: "O(n*a) build, O(k*n/word) query", space: "O(k*n) bits" },
    defaultInput: { records: DEFAULT_RECORDS, query: DEFAULT_QUERY },
    visualType: "grid",
    run,
    pseudocode: [
        "assign a row of n bits to every distinct attribute value",
        "for each record r, set bit r in every bitmap for its values",
        "split the query into required values and alternative values",
        "AND each required bitmap into the result",
        "OR the alternative bitmaps, then AND them into the result",
        "count the set bits of the result bitmap",
        "fetch the matching rows and compare with a scan",
    ],
    education: {
        intuition:
            "If each value keeps a strip of bits saying which rows have it, then a query is bit fiddling. Requiring two values means AND because a row must be one in both strips. Accepting either means OR. Counting rows is counting ones, and the machine works a word of bits per instruction, so the work shrinks by the word size even though the logical answer is unchanged.",
        invariants: [
            "Bit r of a value's bitmap is one exactly when record r carries that value.",
            "The result bitmap is one exactly where the query predicate is true.",
            "The population count of the result equals the number of matching rows.",
            "AND only clears bits and OR only sets bits.",
        ],
        correctness:
            "The build loop sets bit r for every value of record r, so each bitmap is the characteristic vector of that value. Starting the result at all ones and ANDing a required bitmap keeps exactly the rows where every required value held, because a conjunction is true only when each conjunct is. The alternative union is set at index i exactly when some optional value holds there, and ANDing it keeps rows that also satisfy the required part. The final bitmap is therefore the characteristic vector of the query, and its popcount is the number of answers.",
        complexityRationale:
            "Indexing visits each record once per attribute to set bits, which is O(n*a). A query touches k bitmaps of n bits each; with word-parallel operations that is O(k*n/word). Every bitmap stores n bits and there are k of them, so space is O(k*n) bits.",
        uses: [
            "Analytical engines answering multi-predicate filters on columns",
            "Data warehouses with low-cardinality dimensions",
            "Row identifiers for fast intersection and negation",
            "Set operations in inverted-index search engines",
        ],
        references: [
            "O'Neil, P., Model 204 Architecture and Performance, HPTS 1987",
            "Chan, C.-Y. and Ioannidis, Y., Bitmap Index Design and Evaluation, SIGMOD 1998",
            "Wu, K. et al., Fast Bitmap Indexes for Data Warehousing, VLDB 2006",
        ],
        workedExample:
            "The color bitmap for red is 1010100 and the shape bitmap for circle is 1001100. A query requiring red and accepting circle ANDs them to 1000100, so the popcount is two and the matching rows are 0 and 4.",
    },
};

export default module;
