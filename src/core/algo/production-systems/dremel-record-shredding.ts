/**
 * dremel-record-shredding.ts - Dremel Record Shredding With Repetition and Definition Levels
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A column store cannot keep a nested record as one blob, so Dremel first
 * shreds each record into one stream per leaf field. Two small integers travel
 * with every value. The definition level counts how many optional or repeated
 * ancestors on the path are actually present, which tells the reader whether a
 * value is real or a null and where the null sits. The repetition level says at
 * which repeated ancestor the value repeats: zero starts a new record, one
 * starts a new Name element, and two continues the code list inside the same
 * Name element. Reassembling a record is then a matter of replaying the levels.
 *
 * The schema in this demo is a required id, a repeated Name group containing an
 * optional lang and a repeated code list. It is a faithful small example of the
 * algorithm, not a general parser for arbitrary protocol buffer schemas.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(records * fields)
 *   Space: O(values) for the shredded columns
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row zero is the id column, row one the Name.lang column, and row two the
 *     Name.code column.
 *   - Each cell shows a value and its repetition and definition levels, as in
 *     value(rep, def); a null is drawn as the empty-set symbol.
 *   - The value being emitted is yellow; finished values are green and nulls
 *     are marked as visited.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface NameValue {
    lang?: string;
    codes?: string[];
}

interface Row {
    id?: number;
    names?: NameValue[];
}

interface ShredInput {
    records?: Row[];
}

interface Entry {
    value: string;
    rep: number;
    def: number;
    isNull: boolean;
}

const DEFAULT_RECORDS: Row[] = [
    { id: 1, names: [{ lang: "en", codes: ["a", "b"] }, { codes: ["c"] }] },
    { id: 2, names: [] },
    { id: 3, names: [{ lang: "fr", codes: [] }] },
];

const COLUMN_NAMES = ["id", "Name.lang", "Name.code"] as const;

function makeCells(
    columns: Entry[][],
    activeColumn: number,
    activeIndex: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    columns.forEach((entries, column) => {
        entries.forEach((entry, index) => {
            let state: EntityState = "idle";
            if (done) {
                state = entry.isNull ? "visited" : "sorted";
            } else if (column === activeColumn && index === activeIndex) {
                state = "comparing";
            } else if (entry.isNull) {
                state = "visited";
            } else {
                state = "sorted";
            }
            entities.push({
                id: `cell-${column}-${index}`,
                type: "cell",
                label: `${entry.value}(${entry.rep},${entry.def})`,
                value: entry.def,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: column,
                    col: index,
                    rep: entry.rep,
                    def: entry.def,
                    isNull: entry.isNull ? 1 : 0,
                },
            });
        });
    });
    return entities;
}

/** The record shredding generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ShredInput | null) ?? {};
    const records: Row[] =
        Array.isArray(task.records) && task.records.length > 0
            ? task.records.slice(0, 6)
            : DEFAULT_RECORDS;
    const columns: Entry[][] = [[], [], []];
    let step = 0;

    const emit = (
        description: string,
        codeLine: number,
        activeColumn: number,
        activeIndex: number,
        done = false,
    ) => {
        const cols = Math.max(1, ...columns.map((entries) => entries.length));
        return {
            stepNumber: step++,
            entities: makeCells(columns, activeColumn, activeIndex, done),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "grid" as const,
            meta: {
                rows: COLUMN_NAMES.length,
                cols,
                rep: activeColumn >= 0 ? (columns[activeColumn]?.[activeIndex]?.rep ?? -1) : -1,
                def: activeColumn >= 0 ? (columns[activeColumn]?.[activeIndex]?.def ?? -1) : -1,
                column: activeColumn >= 0 ? (COLUMN_NAMES[activeColumn] ?? "") : "",
                idLevels: columns[0]!.map((entry) => [entry.rep, entry.def]),
                langLevels: columns[1]!.map((entry) => [entry.rep, entry.def]),
                codeLevels: columns[2]!.map((entry) => [entry.rep, entry.def]),
                idValues: columns[0]!.map((entry) => entry.value),
                langValues: columns[1]!.map((entry) => entry.value),
                codeValues: columns[2]!.map((entry) => entry.value),
                emitted: columns.reduce((sum, entries) => sum + entries.length, 0),
                done,
            },
        };
    };

    const push = (column: number, entry: Entry) => {
        columns[column]!.push(entry);
        return columns[column]!.length - 1;
    };

    yield emit(
        `Schema: required id, repeated Name with optional lang and repeated code. ${records.length} record(s).`,
        0,
        -1,
        -1,
    );

    for (let r = 0; r < records.length; r += 1) {
        const record = records[r] ?? {};
        yield emit(
            `Record ${r}: id ${record.id ?? 0} with ${record.names?.length ?? 0} Name element(s).`,
            1,
            -1,
            -1,
        );

        const idValue = record.id ?? 0;
        const idIndex = push(0, { value: String(idValue), rep: 0, def: 0, isNull: false });
        yield emit(`Emit id ${idValue} at repetition 0 and definition 0.`, 2, 0, idIndex);

        const names = Array.isArray(record.names) ? record.names : [];
        if (names.length === 0) {
            const langIndex = push(1, { value: "null", rep: 0, def: 0, isNull: true });
            yield emit(
                "No Name element exists, so lang is a null at definition 0.",
                6,
                1,
                langIndex,
            );
            const codeIndex = push(2, { value: "null", rep: 0, def: 0, isNull: true });
            yield emit(
                "No Name element exists, so code is a null at definition 0.",
                7,
                2,
                codeIndex,
            );
            continue;
        }

        for (let k = 0; k < names.length; k += 1) {
            const name = names[k] ?? {};
            yield emit(`Name element ${k} begins.`, 3, -1, -1);
            const baseRep = k === 0 ? 0 : 1;
            yield emit(
                k === 0
                    ? "First Name element: keep the incoming repetition level 0."
                    : "Later Name element: repetition restarts at the Name depth, level 1.",
                k === 0 ? 4 : 5,
                -1,
                -1,
            );

            const lang = name.lang;
            const langDefined = typeof lang === "string";
            const langIndex = push(1, {
                value: langDefined ? lang : "null",
                rep: baseRep,
                def: langDefined ? 2 : 1,
                isNull: !langDefined,
            });
            yield emit(
                langDefined
                    ? `Emit lang ${lang} at repetition ${baseRep} and definition 2.`
                    : `lang is absent, so emit a null at repetition ${baseRep} and definition 1.`,
                6,
                1,
                langIndex,
            );

            const codes = Array.isArray(name.codes) ? name.codes : [];
            if (codes.length === 0) {
                const codeIndex = push(2, { value: "null", rep: baseRep, def: 1, isNull: true });
                yield emit(
                    `code is empty, so emit a null at repetition ${baseRep} and definition 1.`,
                    7,
                    2,
                    codeIndex,
                );
            } else {
                for (let c = 0; c < codes.length; c += 1) {
                    const rep = c === 0 ? baseRep : 2;
                    const codeIndex = push(2, {
                        value: String(codes[c] ?? ""),
                        rep,
                        def: 2,
                        isNull: false,
                    });
                    yield emit(
                        `Emit code ${codes[c]} at repetition ${rep} and definition 2.`,
                        7,
                        2,
                        codeIndex,
                    );
                }
            }
        }
    }

    const summary = COLUMN_NAMES.map(
        (name, column) => `${name}: ${columns[column]!.length} value(s)`,
    ).join("; ");
    yield emit(`Done. ${summary}.`, 8, -1, -1, true);
}

/** The record shredding module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine writing each leaf field of a nested record onto its own strip of paper. A value alone is not enough: the reader must know where a new record starts, where a repeated group starts a new element, and which ancestors were missing when a null appeared. The repetition level answers the first two questions by naming the repeated field that restarted, and the definition level answers the third by counting how deep the path was actually present.",
        invariants: [
            "The first value of each column in a record has repetition level zero.",
            "A repetition level never exceeds the number of repeated fields on the path to the leaf.",
            "A definition level never exceeds the number of optional or repeated fields on the path.",
            "A value is null exactly when its definition level is below the maximum for its column.",
        ],
        correctness:
            "For a leaf at path p, let rep(p) be the number of repeated fields on p and def(p) the number of optional or repeated fields. When a record is walked depth-first, each emitted value records the deepest repeated ancestor that was re-entered since the previous value, which is exactly the repetition level, and the number of path fields that were present, which is exactly the definition level. Conversely, given the levels, a reader can rebuild the record: a repetition level of r says to open new elements for every repeated field deeper than r, and a definition level of d says that the first d optional or repeated fields exist while the rest are null. The levels therefore carry exactly the structure that was removed by shredding, which is why the columns can be reassembled without loss.",
        complexityRationale:
            "Every leaf value in every record is emitted once, and each emission appends to one column, so the time is proportional to the number of values. The columns hold every value and its two levels, so the space is linear in the number of values.",
        uses: [
            "Columnar storage for nested records in Dremel, Parquet, and Arrow",
            "Query engines that read only the leaf columns a query needs",
            "Serialization formats that must preserve optional and repeated structure",
        ],
        references: [
            "Melnik et al., Dremel: Interactive Analysis of Web-Scale Datasets, 2010",
            "The Apache Parquet format specification, nested encoding section",
            "The Apache Arrow columnar format specification",
        ],
        workedExample:
            "For the record id 1, Name [{lang en, code [a, b]}, {code [c]}], the id column gets 1(0,0). The lang column gets en(0,2) followed by null(1,1) because the second Name element exists but has no lang. The code column gets a(0,2), b(2,2) because the code list continued, and c(1,2) because a new Name element started. A record with no Name at all would give null(0,0) in both nested columns.",
    },
    id: "dremel-record-shredding",
    name: "Dremel Record Shredding",
    category: "production-systems",
    complexity: { time: "O(records * fields)", space: "O(values)" },
    defaultInput: { records: DEFAULT_RECORDS },
    visualType: "grid",
    run,
    pseudocode: [
        "define the nested schema and read the records",
        "for each record",
        "emit the required id with repetition and definition zero",
        "for each repeated Name element",
        "the first element keeps the incoming repetition level",
        "later elements restart repetition at the Name depth",
        "emit lang with definition two, or a null at definition one",
        "emit each code at repetition two, or a null at the current definition",
        "done: report every column of values with its levels",
    ],
};

export default module;
