/**
 * radix-join.ts - Radix-Partitioned Hash Join
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A radix join speeds up an equi-join by first scattering both relations into
 * partitions based on the low bits of the join key. Records that can match
 * always land in the same partition pair, so each partition can be joined
 * independently with a small hash table that fits in cache. The build side of
 * a partition is inserted into a hash table keyed by the full key, then every
 * probe record looks up its key and emits one tuple per matching build row.
 * Partitioning costs one linear pass over each relation and makes the later
 * hash tables small, which is why the technique is popular in analytical
 * databases.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|R| + |S| + matches) expected with a good hash
 *   Space: O(|R| + |S|) for the partitions and hash tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid has one row per partition for the build relation and one for
 *     the probe relation; each cell is a record labeled key:payload.
 *   - The record being placed or probed is CYAN; matched records are GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One relation row. */
export interface Record {
    key: number;
    payload: string;
}

/** One joined tuple: key, build payload, probe payload. */
export type Joined = [number, string, string];

const DEFAULT_BUILD: Record[] = [
    { key: 5, payload: "r5a" },
    { key: 1, payload: "r1" },
    { key: 5, payload: "r5b" },
    { key: 2, payload: "r2" },
];

const DEFAULT_PROBE: Record[] = [
    { key: 1, payload: "s1" },
    { key: 5, payload: "s5" },
    { key: 3, payload: "s3" },
    { key: 5, payload: "s5b" },
];

/** Stable scatter of records into 2^bits partitions by the low key bits. */
export function partition(records: Record[], bits: number): Record[][] {
    const size = 1 << bits;
    const parts: Record[][] = Array.from({ length: size }, () => []);
    for (const record of records) {
        const index = ((record.key % size) + size) % size;
        parts[index]?.push(record);
    }
    return parts;
}

/** Hash-join one partition pair, preserving probe order then build order. */
export function joinPartition(build: Record[], probe: Record[]): Joined[] {
    const table = new Map<number, string[]>();
    for (const record of build) {
        const bucket = table.get(record.key);
        if (bucket) bucket.push(record.payload);
        else table.set(record.key, [record.payload]);
    }
    const joined: Joined[] = [];
    for (const record of probe) {
        for (const payload of table.get(record.key) ?? []) {
            joined.push([record.key, payload, record.payload]);
        }
    }
    return joined;
}

/** Nested-loop reference join used to explain the expected output. */
export function nestedLoopJoin(build: Record[], probe: Record[]): Joined[] {
    const joined: Joined[] = [];
    for (const right of probe) {
        for (const left of build) {
            if (left.key === right.key) joined.push([left.key, left.payload, right.payload]);
        }
    }
    return joined;
}

interface CellsInput {
    buildParts: Record[][];
    probeParts: Record[][];
    cols: number;
    active: { row: number; col: number } | null;
    matched: Set<string>;
    done: boolean;
}

/** Build the fixed table of partition rows. */
function makeCells({
    buildParts,
    probeParts,
    cols,
    active,
    matched,
    done,
}: CellsInput): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const rows = buildParts.length * 2;
    for (let row = 0; row < rows; row += 1) {
        const part = row % buildParts.length;
        const relation = row < buildParts.length ? "build" : "probe";
        const records = relation === "build" ? (buildParts[part] ?? []) : (probeParts[part] ?? []);
        for (let col = 0; col < cols; col += 1) {
            const record = records[col];
            const id = `cell-${row}-${col}`;
            const isActive = active !== null && active.row === row && active.col === col;
            const state: EntityState = done
                ? "sorted"
                : isActive
                  ? "comparing"
                  : record && matched.has(id)
                    ? "sorted"
                    : "idle";
            entities.push({
                id,
                type: "cell",
                label: record ? `${record.key}:${record.payload}` : "",
                value: record ? record.key : -1,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    partition: part,
                    relation,
                    key: record ? record.key : -1,
                    payload: record?.payload ?? "",
                },
            });
        }
    }
    return entities;
}

/** The radix join generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { build?: Record[]; probe?: Record[]; bits?: number } | null) ?? {};
    const build = Array.isArray(task.build) && task.build.length > 0 ? task.build : DEFAULT_BUILD;
    const probe = Array.isArray(task.probe) && task.probe.length > 0 ? task.probe : DEFAULT_PROBE;
    const bits =
        typeof task.bits === "number" && task.bits >= 1 && task.bits <= 3
            ? Math.floor(task.bits)
            : 2;
    const partitions = 1 << bits;
    const buildParts = partition(build, bits);
    const probeParts = partition(probe, bits);
    const cols = Math.max(
        1,
        ...buildParts.map((part) => part.length),
        ...probeParts.map((part) => part.length),
    );

    const buildShown: Record[][] = Array.from({ length: partitions }, () => []);
    const probeShown: Record[][] = Array.from({ length: partitions }, () => []);
    const matched = new Set<string>();
    const output: Joined[] = [];
    let step = 0;

    const meta = (phase: string, joined: number, done = false) => ({
        partitions,
        bits,
        rows: partitions * 2,
        cols,
        phase,
        joined,
        output: output.map((tuple) => `${tuple[0]}:${tuple[1]}+${tuple[2]}`),
        done,
    });

    yield {
        stepNumber: step++,
        entities: makeCells({
            buildParts: buildShown,
            probeParts: probeShown,
            cols,
            active: null,
            matched,
            done: false,
        }),
        edges: [],
        description: `Radix join with ${bits} bit(s): ${partitions} partitions for ${build.length} build and ${probe.length} probe records.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta("init", 0),
    };

    for (let part = 0; part < partitions; part += 1) {
        for (const record of buildParts[part] ?? []) {
            buildShown[part]?.push(record);
            const col = (buildShown[part]?.length ?? 1) - 1;
            yield {
                stepNumber: step++,
                entities: makeCells({
                    buildParts: buildShown,
                    probeParts: probeShown,
                    cols,
                    active: { row: part, col },
                    matched,
                    done: false,
                }),
                edges: [],
                description: `Build record ${record.key}:${record.payload} lands in partition ${part} because its low bits are ${record.key % partitions}.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: meta("scatter-build", 0),
            };
        }
    }

    for (let part = 0; part < partitions; part += 1) {
        for (const record of probeParts[part] ?? []) {
            probeShown[part]?.push(record);
            const col = (probeShown[part]?.length ?? 1) - 1;
            yield {
                stepNumber: step++,
                entities: makeCells({
                    buildParts: buildShown,
                    probeParts: probeShown,
                    cols,
                    active: { row: partitions + part, col },
                    matched,
                    done: false,
                }),
                edges: [],
                description: `Probe record ${record.key}:${record.payload} lands in partition ${part}, the same partition as any matching build record.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: meta("scatter-probe", 0),
            };
        }
    }

    for (let part = 0; part < partitions; part += 1) {
        yield {
            stepNumber: step++,
            entities: makeCells({
                buildParts: buildShown,
                probeParts: probeShown,
                cols,
                active: null,
                matched,
                done: false,
            }),
            edges: [],
            description: `Joining partition ${part}: ${buildParts[part]?.length ?? 0} build and ${probeParts[part]?.length ?? 0} probe records.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta("partition", output.length),
        };
        for (let index = 0; index < (buildParts[part]?.length ?? 0); index += 1) {
            yield {
                stepNumber: step++,
                entities: makeCells({
                    buildParts: buildShown,
                    probeParts: probeShown,
                    cols,
                    active: { row: part, col: index },
                    matched,
                    done: false,
                }),
                edges: [],
                description: `Inserting build record ${buildParts[part]?.[index]?.key}:${buildParts[part]?.[index]?.payload} into the partition hash table.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: meta("build", output.length),
            };
        }
        for (let index = 0; index < (probeParts[part]?.length ?? 0); index += 1) {
            const record = probeParts[part]?.[index];
            if (!record) continue;
            const hits = (buildParts[part] ?? []).filter(
                (candidate) => candidate.key === record.key,
            );
            for (const hit of hits) {
                const buildIndex = (buildParts[part] ?? []).indexOf(hit);
                matched.add(`cell-${part}-${buildIndex}`);
                matched.add(`cell-${partitions + part}-${index}`);
                output.push([record.key, hit.payload, record.payload]);
            }
            yield {
                stepNumber: step++,
                entities: makeCells({
                    buildParts: buildShown,
                    probeParts: probeShown,
                    cols,
                    active: { row: partitions + part, col: index },
                    matched,
                    done: false,
                }),
                edges: [],
                description: `Probing key ${record.key} finds ${hits.length} match(es) in partition ${part}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: meta("probe", output.length),
            };
        }
        yield {
            stepNumber: step++,
            entities: makeCells({
                buildParts: buildShown,
                probeParts: probeShown,
                cols,
                active: null,
                matched,
                done: false,
            }),
            edges: [],
            description: `Appending ${output.length} accumulated tuple(s) after partition ${part}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: meta("append", output.length),
        };
    }

    const expected = nestedLoopJoin(build, probe);
    const actualKeys = output.map((tuple) => tuple.join("|")).sort();
    const expectedKeys = expected.map((tuple) => tuple.join("|")).sort();
    yield {
        stepNumber: step,
        entities: makeCells({
            buildParts: buildShown,
            probeParts: probeShown,
            cols,
            active: null,
            matched,
            done: true,
        }),
        edges: [],
        description: `Joined ${output.length} tuple(s); nested-loop join produces ${expected.length}, ${actualKeys.join(",") === expectedKeys.join(",") ? "identical" : "different"} multisets.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: meta("done", output.length, true),
    };
}

/** The radix join module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two large relations cannot be hash-joined at once if the hash table does not fit in cache. Radix partitioning cuts the problem into many small pieces: a record only ever matches records with the same low key bits, so each piece is joined on its own with a tiny table. The scatter pass is sequential memory access, and the join pass stays inside cache, which is why the technique is fast in practice.",
        invariants: [
            "Matching records always share the same partition because equality implies equal low bits.",
            "Partitioning is stable within a partition, preserving input order.",
            "Every emitted tuple has equal keys on the build and probe sides.",
            "The output multiset equals the nested-loop join multiset.",
        ],
        correctness:
            "If two records have equal keys then their keys agree on the low r bits, so they are placed in the same partition pair. Conversely records in different partitions cannot match, so processing partitions separately loses no tuple. Inside a partition the hash table maps each key to all build payloads, and probing a record emits exactly the build rows with that key, which is the definition of the equi-join. Concatenating the partition outputs therefore yields exactly all matching pairs, each once.",
        complexityRationale:
            "Scattering both relations is one pass over all records. Building and probing the hash tables touches each record a constant number of times on average, and emitting matches costs one step per output tuple. The partitions hold every record, so space is linear in the input size.",
        uses: [
            "In-memory hash joins in analytical query engines",
            "NUMA-aware parallel joins where each partition is processed by one core",
            "Distributed joins that repartition both sides by a join key",
        ],
        references: [
            "Manegold, Boncz, and Kersten, Optimizing Main-Memory Join on Modern Hardware, 2002",
            "Balkesen et al., Multi-Core, Main-Memory Joins: Sort vs. Hash Revisited, 2013",
            "Krikellas, Viglas, and Cintra, Generating Code for Holistic Query Evaluation, 2010",
        ],
        workedExample:
            "With 2-bit partitioning, key 5 goes to partition 1 and key 1 to partition 1 as well, while key 2 goes to partition 2. A probe record with key 5 is scattered to partition 1, where the build table contains both r5a and r5b, so it emits two tuples. A probe with key 3 lands in partition 3 and finds no build record there, so it emits nothing.",
    },
    id: "radix-join",
    name: "Radix-Partitioned Hash Join",
    category: "production-systems",
    complexity: { time: "O(|R| + |S| + matches)", space: "O(|R| + |S|)" },
    defaultInput: { build: DEFAULT_BUILD, probe: DEFAULT_PROBE, bits: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "choose r radix bits so the key space splits into 2^r partitions",
        "scatter every build record into the partition named by its low r key bits",
        "scatter every probe record the same way",
        "for each partition pair",
        "insert the build records into a hash table keyed by the full key",
        "probe each probe record and emit every matching build payload",
        "append the partition matches to the output",
        "done: compare the joined tuples with a nested-loop join",
    ],
};

export default module;
