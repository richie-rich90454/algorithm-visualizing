/**
 * todd-coxeter-coset-enumeration.ts - Enumerate cosets of a finitely presented group.
 *
 * A presentation <x1, ..., xn | r1, ..., rm> describes a group by generators
 * and relators. Todd-Coxeter fills a coset table: one row per coset of a
 * subgroup, one column per generator and its inverse, and in each cell the
 * coset reached by multiplying on the right. Starting from coset 1, the
 * algorithm traces every relator from every known coset. An empty cell is
 * filled with a brand-new coset; if a trace ends somewhere other than where it
 * started, the two rows are merged by a coincidence step. When no cell changes
 * anymore, the number of live rows is the index of the subgroup.
 *
 * Lowercase letters are generators and uppercase letters are their inverses,
 * so "aB" means a followed by b inverse.
 *
 *   Time:  O(passes * relators * cosets * length)
 *   Space: O(cosets * generators)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const COSET_LIMIT = 200;
const PASS_LIMIT = 60;

interface ParsedPresentation {
    generators: string[];
    words: number[][];
    labels: string[];
}

function parsePresentation(input: unknown): ParsedPresentation {
    const task = (input as { generators?: unknown; relators?: unknown } | null) ?? {};
    const generators = Array.isArray(task.generators)
        ? task.generators
              .filter((item): item is string => typeof item === "string" && item.length === 1)
              .slice(0, 4)
        : ["a", "b"];
    const relators = Array.isArray(task.relators)
        ? task.relators
              .filter((item): item is string => typeof item === "string")
              .slice(0, 8)
              .map((item) => item.slice(0, 50))
        : ["aaa", "bb", "abab"];
    if (generators.length === 0) throw new Error("at least one generator is required");
    if (relators.length === 0) throw new Error("at least one relator is required");
    const words: number[][] = [];
    for (const relator of relators) {
        const word: number[] = [];
        for (const symbol of relator) {
            const lower = symbol.toLowerCase();
            const index = generators.indexOf(lower);
            if (index < 0)
                throw new Error(`relator "${relator}" uses the unknown generator "${symbol}"`);
            word.push(symbol === lower ? 2 * index : 2 * index + 1);
        }
        if (word.length === 0) throw new Error("a relator must not be empty");
        words.push(word);
    }
    return { generators, words, labels: relators };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    let presentation: ParsedPresentation;
    try {
        presentation = parsePresentation(input);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const entities: VisualEntity[] = [
            {
                id: "cell-error",
                type: "cell",
                label: "invalid presentation",
                value: "invalid",
                state: "error",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: 0 },
            },
        ];
        yield {
            stepNumber: 0,
            entities,
            edges: [],
            description: `Stopped: ${message}.`,
            codeLineNumber: 0,
            layout: "grid",
            meta: { valid: false },
        };
        return;
    }

    const generatorCount = presentation.generators.length;
    const columns = 2 * generatorCount;
    const table: number[][] = [new Array<number>(columns).fill(-1)];
    const parent: number[] = [0];
    let next = 1;
    let step = 0;

    const find = (value: number): number => {
        let root = value;
        while (parent[root] !== root) root = parent[root] as number;
        let current = value;
        while (parent[current] !== current) {
            const following = parent[current] as number;
            parent[current] = root;
            current = following;
        }
        return root;
    };

    const get = (coset: number, column: number): number => {
        const root = find(coset);
        const value = table[root]?.[column] ?? -1;
        return value === -1 ? -1 : find(value);
    };

    let highlightRow = -1;
    let highlightColumn = -1;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const live: number[] = [];
        for (let coset = 0; coset < next; coset += 1) if (find(coset) === coset) live.push(coset);
        const rows = live.map((coset) =>
            Array.from({ length: columns }, (_, column) => get(coset, column)),
        );
        const entities: VisualEntity[] = [];
        rows.forEach((row, rowIndex) => {
            row.forEach((value, column) => {
                entities.push({
                    id: `coset-${rowIndex}-${column}`,
                    type: "cell" as const,
                    label: value === -1 ? "." : String(value + 1),
                    value: value === -1 ? "." : value + 1,
                    state: (rowIndex === highlightRow && column === highlightColumn
                        ? "comparing"
                        : value === -1
                          ? "idle"
                          : "sorted") as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: rowIndex, col: column },
                });
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows: rows.length,
                cols: columns,
                index: rows.length,
                cosets: live,
                table: rows,
                ...meta,
            },
        };
    };

    yield frame("Start with coset 1 and an empty table row.", 0);

    const define = function* (
        coset: number,
        column: number,
    ): Generator<VisualFrame, number, unknown> {
        const root = find(coset);
        const created = next;
        next += 1;
        table.push(new Array<number>(columns).fill(-1));
        parent.push(created);
        table[root]![column] = created;
        table[created]![column ^ 1] = root;
        highlightRow = -1;
        highlightColumn = -1;
        yield frame(
            `Column ${column + 1} of coset ${root + 1} was empty, so create coset ${created + 1} and its inverse entry.`,
            3,
            { definedCoset: created },
        );
        return created;
    };

    const coincide = function* (
        first: number,
        second: number,
    ): Generator<VisualFrame, void, unknown> {
        const queue: Array<[number, number]> = [[first, second]];
        while (queue.length > 0) {
            const pair = queue.pop() as [number, number];
            let x = find(pair[0]);
            let y = find(pair[1]);
            if (x === y) continue;
            if (x > y) [x, y] = [y, x];
            parent[y] = x;
            yield frame(`The trace ended at coset ${y + 1}, so merge it into coset ${x + 1}.`, 4, {
                merged: y,
                into: x,
            });
            for (let column = 0; column < columns; column += 1) {
                const fromX = table[x]?.[column] ?? -1;
                const fromY = table[y]?.[column] ?? -1;
                if (fromY === -1) continue;
                if (fromX === -1) {
                    table[x]![column] = fromY;
                } else if (find(fromX) !== find(fromY)) {
                    queue.push([fromX, fromY]);
                }
                table[y]![column] = -1;
                highlightRow = -1;
                highlightColumn = column;
                yield frame(`Rewrite column ${column + 1} of the merged row.`, 4, { column });
            }
        }
    };

    let changed = true;
    let passes = 0;
    let capped = false;
    while (changed && passes < PASS_LIMIT) {
        changed = false;
        passes += 1;
        for (let relatorIndex = 0; relatorIndex < presentation.words.length; relatorIndex += 1) {
            const word = presentation.words[relatorIndex] as number[];
            const label = presentation.labels[relatorIndex] as string;
            for (let start = 0; start < next; start += 1) {
                if (find(start) !== start) continue;
                yield frame(`Scan relator "${label}" from coset ${start + 1}.`, 1, {
                    relator: label,
                    startCoset: start,
                });
                let current = start;
                for (const column of word) {
                    let reached = get(current, column);
                    if (reached === -1) {
                        if (next >= COSET_LIMIT) {
                            capped = true;
                            break;
                        }
                        reached = yield* define(current, column);
                        changed = true;
                    }
                    current = reached;
                    highlightRow = -1;
                    highlightColumn = column;
                    yield frame(`Follow column ${column + 1} to coset ${current + 1}.`, 2, {
                        relator: label,
                        coset: current,
                    });
                }
                if (capped) break;
                if (current !== start) {
                    yield* coincide(start, current);
                    changed = true;
                }
            }
            if (capped) break;
        }
        yield frame(
            changed
                ? `Pass ${passes} changed the table, so scan again.`
                : `Pass ${passes} changed nothing, so stop.`,
            5,
            { passes },
        );
    }

    const live: number[] = [];
    for (let coset = 0; coset < next; coset += 1) if (find(coset) === coset) live.push(coset);
    const finalTable = live.map((coset) =>
        Array.from({ length: columns }, (_, column) => get(coset, column)),
    );
    const complete = finalTable.every((row) => row.every((value) => value !== -1));
    highlightRow = -1;
    highlightColumn = -1;
    yield frame(
        `Done: ${live.length} coset(s); the table is ${complete ? "complete" : "incomplete"}.`,
        6,
        { valid: complete && !capped, capped, passes },
    );
}

const module: AlgorithmModule = {
    id: "todd-coxeter-coset-enumeration",
    name: "Todd-Coxeter Coset Enumeration",
    category: "math",
    complexity: { time: "O(passes * relators * cosets * length)", space: "O(cosets * generators)" },
    defaultInput: { generators: ["a", "b"], relators: ["aaa", "bb", "abab"] },
    visualType: "grid",
    run,
    pseudocode: [
        "start with coset 1 and an empty table row",
        "for each relator and each starting coset",
        "trace the relator symbol by symbol through the table",
        "when a column is empty, create a new coset and its inverse entry",
        "if the trace ends at a different coset, merge the two rows, rewriting entries (which may trigger more merges)",
        "repeat the scan until no entry changes",
        "done: the number of live rows is the index of the subgroup",
    ],
    education: {
        intuition:
            "Think of the cosets as rooms and the generators as doors. A relator is a round trip that must return to the starting room in the group, so in the coset table it must also close a loop. Todd-Coxeter fills the unknown doors by opening new rooms, and whenever a relator loop lands in the wrong room it concludes that the two rooms were the same all along and merges them. Enumeration ends when every loop closes and every door is defined.",
        invariants: [
            "Every defined cell and its inverse column point back at each other.",
            "Merged cosets are represented by the smallest live number, and lookups always resolve to that representative.",
            "Each relator traced from a live coset finishes at the same coset.",
            "The number of live rows never increases; definitions add rows and merges remove them.",
        ],
        correctness:
            "The table is a partial action of the free group on the cosets. Defining a new column extends the action, and merging two rows that a relator identifies is the only consistent option, so every step preserves the property that the action factors through the relations. When the table is complete and every relator closes from every coset, it is a genuine transitive action of the presented group, and its number of rows is the index of the subgroup. The cap on new cosets is what guarantees termination even for presentations that never close.",
        complexityRationale:
            "Each pass scans every relator from every live coset and follows one symbol per column, costing O(relators * cosets * length). Definitions and merges are O(columns) each. The table stores O(cosets * generators) entries, and the number of passes is bounded by the cap.",
        uses: [
            "Computing the order of a finitely presented group",
            "Testing whether a presentation collapses to the trivial group",
            "Constructing permutation representations of groups",
            "Verifying group presentations in computational algebra systems",
        ],
        references: [
            "Todd and Coxeter, A practical method for enumerating cosets of a finite abstract group (1936)",
            "Holt, Handbook of Computational Group Theory, Chapman and Hall (2005)",
            "Sims, Computation with Finitely Presented Groups, Cambridge University Press (1994)",
        ],
        workedExample:
            "For <a,b | a^3, b^2, (ab)^2> the scan defines cosets while tracing a^3 and b^2, and the relator abab forces several coincidences. After the merges settle the live table has 6 rows, the order of the symmetric group S3.",
    },
};

export default module;
