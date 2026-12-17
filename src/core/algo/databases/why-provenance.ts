/**
 * why-provenance.ts - Why-Provenance for Conjunctive Queries
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An answer to a query can usually be derived in more than one way. Provenance
 * records, for each output tuple, the sets of input tuples that jointly derive
 * it. For a conjunctive query the evaluation is a nested-loop join: extend a
 * binding atom by atom, and when every atom is matched, the tuple ids collected
 * along the way form one witness. Grouping witnesses by the head tuple gives
 * the why-provenance:
 *
 *   provenance[head] = { ids | ids is a complete matching of the body
 *                        and projecting ids onto the head gives head }
 *
 * Each witness is a sufficient explanation: removing any of its tuples breaks
 * that derivation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(product over atoms of |relation|) in the worst case
 *   Space: O(W · A) for W witnesses of A tuple ids each
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per (atom, tuple); rows are body atoms, columns are tuple
 *     slots of that atom's relation.
 *   - Tuples in the current binding are YELLOW (comparing); atoms already
 *     joined are BLUE (visited).
 *   - meta carries the current binding and the provenance of each answer.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Value = string | number;

interface Tuple {
    id: string;
    values: Value[];
}

interface Atom {
    relation: string;
    vars: string[];
}

interface Query {
    head: string[];
    body: Atom[];
}

interface Task {
    relations: Record<string, Tuple[]>;
    query: Query;
}

const DEFAULT_RELATIONS: Record<string, Tuple[]> = {
    R: [
        { id: "r1", values: [1, "a"] },
        { id: "r2", values: [2, "b"] },
    ],
    S: [
        { id: "s1", values: [1, "x"] },
        { id: "s2", values: [1, "y"] },
        { id: "s3", values: [2, "z"] },
    ],
};

const DEFAULT_QUERY: Query = {
    head: ["X"],
    body: [
        { relation: "R", vars: ["X", "Z"] },
        { relation: "S", vars: ["X", "Y"] },
    ],
};

function cleanNames(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    const names: string[] = [];
    for (const entry of value) {
        if (typeof entry === "string" && entry.length > 0 && !names.includes(entry))
            names.push(entry);
    }
    return names;
}

function normalize(input: unknown): Task {
    const task = (input as { relations?: unknown; query?: unknown } | null) ?? {};
    const relations: Record<string, Tuple[]> = {};
    if (task.relations && typeof task.relations === "object") {
        for (const [name, raw] of Object.entries(task.relations as Record<string, unknown>)) {
            if (!Array.isArray(raw)) continue;
            const tuples: Tuple[] = [];
            raw.forEach((entry, index) => {
                const record = entry as { id?: unknown; values?: unknown };
                const values = Array.isArray(record?.values)
                    ? record.values.map((value) =>
                          typeof value === "number" ? value : String(value),
                      )
                    : Array.isArray(entry)
                      ? entry.map((value) => (typeof value === "number" ? value : String(value)))
                      : [];
                if (values.length === 0) return;
                const id =
                    typeof record?.id === "string" && record.id.length > 0
                        ? record.id
                        : `${name}${index}`;
                tuples.push({ id, values });
            });
            if (tuples.length > 0) relations[name] = tuples;
        }
    }

    const rawQuery = (task.query as { head?: unknown; body?: unknown } | undefined) ?? {};
    const body: Atom[] = [];
    if (Array.isArray(rawQuery.body)) {
        for (const entry of rawQuery.body) {
            const atom = entry as { relation?: unknown; vars?: unknown };
            const relation = typeof atom.relation === "string" ? atom.relation : "";
            const vars = cleanNames(atom.vars);
            if (relations[relation] && vars.length > 0) body.push({ relation, vars });
            if (body.length >= 4) break;
        }
    }
    const head = cleanNames(rawQuery.head);

    if (body.length === 0) {
        return {
            relations: Object.fromEntries(
                Object.entries(DEFAULT_RELATIONS).map(([name, tuples]) => [
                    name,
                    tuples.map((tuple) => ({ ...tuple, values: [...tuple.values] })),
                ]),
            ),
            query: {
                head: [...DEFAULT_QUERY.head],
                body: DEFAULT_QUERY.body.map((atom) => ({ ...atom, vars: [...atom.vars] })),
            },
        };
    }
    return {
        relations,
        query: {
            head: head.length > 0 ? head : [...new Set(body.flatMap((atom) => atom.vars))],
            body,
        },
    };
}

const keyOf = (values: Value[]): string => values.map((value) => String(value)).join("|");

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { relations, query } = normalize(input);
    const maxTuples = Math.max(...query.body.map((atom) => relations[atom.relation]?.length ?? 0));
    const provenance = new Map<string, Set<string>>();
    let currentIds: string[] = [];
    let currentEnv: Record<string, Value> = {};
    let currentAtom = -1;
    let matches = 0;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        query.body.forEach((atom, row) => {
            const tuples = relations[atom.relation] ?? [];
            for (let col = 0; col < maxTuples; col += 1) {
                const tuple = tuples[col];
                let state: EntityState = "unvisited";
                if (!tuple) state = "unvisited";
                else if (currentIds.includes(tuple.id)) state = "comparing";
                else if (row < currentAtom) state = "visited";
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label: tuple ? tuple.id : "-",
                    value: tuple ? tuple.id : "",
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, atom: atom.relation, tuple: tuple?.id ?? "" },
                });
            }
        });
        const provenanceObject: Record<string, string[][]> = {};
        for (const [key, witnesses] of provenance)
            provenanceObject[key] = [...witnesses].map((witness) => witness.split(","));
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: query.body.length,
                cols: maxTuples,
                head: [...query.head],
                binding: { ...currentEnv },
                tupleIds: [...currentIds],
                matches,
                provenance: provenanceObject,
                ...extra,
            },
        };
    };

    yield frame(
        `Read ${query.body.length} atom(s) over relations ${query.body.map((atom) => atom.relation).join(", ")}; head is (${query.head.join(", ")}).`,
        0,
    );

    const record = (env: Record<string, Value>, ids: string[]): void => {
        const key = keyOf(query.head.map((variable) => env[variable] ?? ""));
        const witness = [...ids].sort().join(",");
        if (!provenance.has(key)) provenance.set(key, new Set());
        provenance.get(key)!.add(witness);
    };

    function* extend(
        atomIndex: number,
        env: Record<string, Value>,
        ids: string[],
    ): Generator<VisualFrame, void, unknown> {
        if (atomIndex === query.body.length) {
            currentIds = ids;
            currentEnv = env;
            matches += 1;
            record(env, ids);
            yield frame(
                `Complete match ${matches}: (${query.head.map((variable) => `${variable}=${env[variable] ?? ""}`).join(", ")}) from {${[...ids].sort().join(", ")}}.`,
                3,
                {
                    headTuple: query.head.map((variable) => env[variable] ?? ""),
                },
            );
            return;
        }

        const atom = query.body[atomIndex] as Atom;
        currentAtom = atomIndex;
        currentIds = ids;
        currentEnv = env;
        yield frame(
            `Join atom ${atomIndex + 1}: ${atom.relation}(${atom.vars.join(", ")}) against ${(relations[atom.relation] ?? []).length} tuple(s).`,
            1,
            {
                atom: atomIndex + 1,
                relation: atom.relation,
            },
        );

        for (const tuple of relations[atom.relation] ?? []) {
            const next: Record<string, Value> = { ...env };
            let compatible = true;
            for (let position = 0; position < atom.vars.length; position += 1) {
                const variable = atom.vars[position] as string;
                const value = tuple.values[position];
                if (value === undefined) continue;
                if (Object.hasOwn(next, variable) && next[variable] !== value) {
                    compatible = false;
                    break;
                }
                next[variable] = value;
            }
            if (!compatible) continue;
            currentIds = [...ids, tuple.id];
            currentEnv = next;
            yield frame(
                `Extend with ${tuple.id}: {${currentIds.join(", ")}} binds ${Object.entries(next)
                    .map(([name, value]) => `${name}=${value}`)
                    .join(", ")}.`,
                2,
                {
                    extended: tuple.id,
                },
            );
            yield* extend(atomIndex + 1, next, currentIds);
        }
    }

    yield* extend(0, {}, []);

    currentAtom = query.body.length;
    currentIds = [];
    currentEnv = {};
    yield frame(
        `Group ${matches} match(es) by the head tuple; ${provenance.size} distinct answer(s).`,
        4,
        {
            answers: [...provenance.keys()],
        },
    );

    const witnessCount = [...provenance.values()].reduce(
        (sum, witnesses) => sum + witnesses.size,
        0,
    );
    yield frame(
        `Keep every witness: ${witnessCount} derivation(s) across ${provenance.size} answer(s).`,
        5,
        {
            witnessCount,
        },
    );

    yield frame(
        `Done: ${[...provenance.entries()].map(([key, witnesses]) => `(${key}) <- {${[...witnesses].join("} or {")}}`).join("; ")}.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "why-provenance",
    name: "Why-Provenance",
    category: "databases",
    complexity: { time: "O(product of relation sizes)", space: "O(W · A)" },
    defaultInput: { relations: DEFAULT_RELATIONS, query: DEFAULT_QUERY },
    visualType: "grid",
    run,
    pseudocode: [
        "read the relations and the conjunctive query",
        "for each atom in the body, join it against the matching tuples",
        "extend the current binding when the atom's variables agree",
        "record the set of tuple ids as a witness for the derived fact",
        "group witnesses by the head tuple",
        "keep every witness that derives an output tuple",
        "done: report the why-provenance of each answer",
    ],
    education: {
        intuition:
            "A database answer is rarely supported by one unique set of rows; joins match many combinations. Provenance turns each successful combination into a witness, a minimal explanation of why the answer exists. Grouping witnesses by answer shows all the independent reasons a tuple is returned, which is exactly what a user needs when asking why a surprising row appeared or which input to remove to make it disappear.",
        invariants: [
            "Every witness is a set of tuple ids, one from each atom of the body.",
            "The bindings in a witness agree on every shared variable.",
            "Projecting a witness onto the head variables yields the answer it explains.",
            "Removing any tuple of a witness destroys that particular derivation.",
        ],
        correctness:
            "The nested loop enumerates every function from atoms to tuples, extending only when the atom's variables are consistent with the binding so far. By induction on the atom index, the bindings at depth k are exactly the partial matchings of the first k atoms, so the complete matches are exactly the homomorphisms from the body to the instance. Recording the tuple ids of each complete match and grouping by the projected head values therefore produces exactly the set of witnesses for each answer. The test enumerates the cartesian product of the relations, filters consistent combinations, and groups them independently, then compares the resulting witness sets.",
        complexityRationale:
            "Without indexes the join considers every combination of tuples, one from each atom, so the worst case is the product of the relation sizes. Each completed match copies a binding of at most the number of variables, and each witness stores one tuple id per atom, giving the stated space bound.",
        uses: [
            "Explaining unexpected rows in a query result",
            "Debugging data pipelines and ETL transformations",
            "Data lineage and audit trails for regulated data",
            "Trust and annotation in probabilistic or uncertain databases",
        ],
        references: [
            "J. Cheney, L. Chiticariu, W. Tan, 'Provenance in databases: why, how, and where', Foundations and Trends in Databases, 2009",
            "P. Buneman, S. Khanna, W. Tan, 'Why and where: a characterization of data provenance', ICDT, 2001",
            "T. Green, G. Karvounarakis, V. Tannen, 'Provenance semirings', PODS, 2007",
        ],
        workedExample:
            "With R = {r1: (1, a), r2: (2, b)} and S = {s1: (1, x), s2: (1, y), s3: (2, z)} and the query X :- R(X, Z), S(X, Y): the matches are r1 with s1 and s2, and r2 with s3. Grouping by X gives X = 1 with witnesses {r1, s1} and {r1, s2}, and X = 2 with witness {r2, s3}. The answer X = 1 has two independent explanations, so dropping r1 removes both while dropping s1 removes only one.",
    },
};

export default module;
