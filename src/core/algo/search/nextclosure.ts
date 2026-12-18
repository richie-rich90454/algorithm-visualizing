/**
 * nextclosure.ts – NextClosure Concept Enumeration
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Formal concept analysis turns a context (objects × attributes with an
 * incidence relation) into a lattice of concepts. A concept is a pair (X, B)
 * where B is exactly the set of attributes shared by X, and X is exactly the
 * set of objects sharing B. Ganter's NextClosure algorithm enumerates every
 * concept exactly once without storing the ones already seen: from a closed
 * attribute set B it tries attributes from the last to the first, closes
 * B ∪ {i}, and accepts the closure when it agrees with B on all attributes
 * below i. That yields the next set in lectic order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|C| · m · |O| · m) for |C| concepts, m attributes, |O| objects
 *   Space: O(|O| · m) for the context plus O(m) for the current set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Attributes in the current closed set are BLUE (active).
 *   - Objects in its extent are PINK (highlight).
 *   - The attribute being tried is YELLOW (comparing); a rejected one is RED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - No concept is emitted twice and every concept is emitted.
 *   - The order is lectic (colexicographic) on attribute sets.
 *   - Only the current concept is kept in memory.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ContextTask {
    objects: string[];
    attributes: string[];
    relation: boolean[][];
}

function makeCells(
    objects: string[],
    attributes: string[],
    relation: boolean[][],
    chosen: Set<number>,
    extent: number[],
    overrides: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    objects.forEach((object, o) => {
        attributes.forEach((attribute, a) => {
            const key = `${o}-${a}`;
            const base: EntityState = chosen.has(a)
                ? "active"
                : extent.includes(o)
                  ? "highlight"
                  : "idle";
            cells.push({
                id: `ctx-${o}-${a}`,
                type: "cell" as const,
                label: relation[o]?.[a] ? "1" : "0",
                value: relation[o]?.[a] ? 1 : 0,
                state: overrides.get(key) ?? base,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: o, col: a, object, attribute },
            });
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<ContextTask> | null) ?? {};
    const objects: string[] =
        Array.isArray(task.objects) && task.objects.length > 0
            ? task.objects.map(String)
            : ["o1", "o2", "o3", "o4", "o5"];
    const attributes: string[] =
        Array.isArray(task.attributes) && task.attributes.length > 0
            ? task.attributes.map(String)
            : ["a", "b", "c", "d"];
    const relation: boolean[][] =
        Array.isArray(task.relation) && task.relation.length === objects.length
            ? task.relation
            : [
                  [true, true, false, false],
                  [true, false, true, false],
                  [false, true, true, false],
                  [false, false, true, true],
                  [true, false, false, true],
              ];
    const m = attributes.length;
    const allAttributes = Array.from({ length: m }, (_, a) => a);

    const extentOf = (set: Set<number>): number[] =>
        objects
            .map((_object, o) => o)
            .filter((o) => allAttributes.every((a) => !set.has(a) || relation[o]?.[a] === true));

    const intentOf = (extent: number[]): Set<number> =>
        new Set(allAttributes.filter((a) => extent.every((o) => relation[o]?.[a] === true)));

    const close = (set: Set<number>): Set<number> => intentOf(extentOf(set));

    let step = 0;
    let concepts = 0;
    const conceptList: string[] = [];

    const frame = (
        chosen: Set<number>,
        extent: number[],
        overrides: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | string[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(objects, attributes, relation, chosen, extent, overrides),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: objects.length,
            cols: m,
            concepts,
            chosen: [...chosen].sort((x, y) => x - y).map((a) => attributes[a] as string),
            extent: extent.map((o) => objects[o] as string),
            conceptList: [...conceptList],
            ...extra,
        },
    });

    let current = close(new Set<number>());
    yield frame(
        current,
        extentOf(current),
        new Map(),
        `Context with ${objects.length} objects and ${m} attributes; start at B ← ∅″.`,
        0,
    );

    let guard = 0;
    const limit = 2 ** m + 4;
    let searching = true;
    while (searching && guard < limit) {
        guard += 1;
        const extent = extentOf(current);
        concepts += 1;
        conceptList.push(
            `{${extent.map((o) => objects[o]).join(",")}}|{${[...current]
                .sort((x, y) => x - y)
                .map((a) => attributes[a])
                .join(",")}}`,
        );
        yield frame(
            current,
            extent,
            new Map(),
            `Concept ${concepts}: extent {${extent.map((o) => objects[o]).join(", ")}} and intent {${[
                ...current,
            ]
                .sort((x, y) => x - y)
                .map((a) => attributes[a])
                .join(", ")}}.`,
            1,
            { concept: concepts },
        );

        let advanced = false;
        for (let i = 0; i < m && !advanced; i += 1) {
            if (current.has(i)) continue;
            const seed = new Set<number>([i]);
            for (const a of current) if (a > i) seed.add(a);
            const trying = new Map<string, EntityState>();
            objects.forEach((_object, o) => trying.set(`${o}-${i}`, "comparing"));
            yield frame(
                current,
                extent,
                trying,
                `Trying attribute ${attributes[i]} (index ${i}).`,
                2,
                { attribute: attributes[i] as string, index: i },
            );
            const candidate = close(seed);
            const candidateExtent = extentOf(candidate);
            const closed = new Map<string, EntityState>();
            candidateExtent.forEach((o) => {
                candidate.forEach((a) => {
                    if (relation[o]?.[a]) closed.set(`${o}-${a}`, "sorted");
                });
            });
            yield frame(
                current,
                extent,
                closed,
                `Closure of (B above ${i}) ∪ {${attributes[i]}} adds {${[...candidate]
                    .sort((x, y) => x - y)
                    .map((a) => attributes[a])
                    .join(", ")}}.`,
                3,
                { attribute: attributes[i] as string, index: i },
            );
            const agrees = Array.from({ length: m - i - 1 }, (_, offset) => i + 1 + offset).every(
                (a) => candidate.has(a) === current.has(a),
            );
            if (agrees) {
                current = candidate;
                advanced = true;
                yield frame(
                    current,
                    candidateExtent,
                    new Map(),
                    `Agrees above index ${i}, so the next concept is {${[...current]
                        .sort((x, y) => x - y)
                        .map((a) => attributes[a])
                        .join(", ")}}.`,
                    4,
                    { attribute: attributes[i] as string, index: i },
                );
            } else {
                const rejected = new Map<string, EntityState>();
                objects.forEach((_object, o) => rejected.set(`${o}-${i}`, "error"));
                yield frame(
                    current,
                    extent,
                    rejected,
                    `Closure differs from B above index ${i}; keep scanning higher attributes.`,
                    5,
                    { attribute: attributes[i] as string, index: i },
                );
            }
        }
        if (!advanced) searching = false;
    }

    yield frame(
        current,
        extentOf(current),
        new Map(),
        `Done: ${concepts} concept(s) enumerated in lectic order.`,
        6,
        { total: concepts },
    );
}

const module: AlgorithmModule = {
    id: "nextclosure",
    name: "NextClosure Concept Enumeration",
    category: "searching",
    complexity: { time: "O(|C|·m²·|O|)", space: "O(|O|·m)" },
    defaultInput: {
        objects: ["o1", "o2", "o3", "o4", "o5"],
        attributes: ["a", "b", "c", "d"],
        relation: [
            [true, true, false, false],
            [true, false, true, false],
            [false, true, true, false],
            [false, false, true, true],
            [true, false, false, true],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the formal context and start B ← ∅″",
        "output the concept (B′, B)",
        "for i ← 0 to m-1, skip attributes already in B",
        "form C ← ((B above i) ∪ {i})″ by taking common objects, then common attributes",
        "if C agrees with B on every attribute above i, accept C and continue",
        "otherwise keep trying the remaining attributes",
        "done: every concept is enumerated once in lectic order",
    ],
    education: {
        intuition:
            "Concepts are the closed sets of a context: pick attributes, take the objects that have all of them, then take the attributes shared by those objects. NextClosure walks these closed sets in a fixed lexicographic order and finds each next one by closing B ∪ {i} for the largest suitable i, so nothing needs to be stored.",
        invariants: [
            "B always equals its double closure B″.",
            "Every accepted C agrees with B on all indices above i, which makes the sequence strictly lectic-increasing.",
            "Skipping i already in B is safe because i must be added to reach a new concept.",
        ],
        correctness:
            "Among all closed sets greater than B, the smallest differs from B at some lowest index i, agrees above i, and contains i. For each i the closure of (B above i) ∪ {i} is the smallest closed set that does that, so the first i whose closure agrees above i yields exactly the next concept. Since the sequence strictly increases and every concept is its own successor's predecessor, the enumeration is complete and duplicate-free.",
        complexityRationale:
            "Each concept costs up to m closure computations. A closure intersects |O| objects for each attribute and then scans m attributes for each surviving object, O(|O|·m). With |C| concepts the total is O(|C|·m²·|O|), and only the context, the current set, and one candidate are stored.",
        uses: [
            "Building concept lattices for knowledge discovery and ontology engineering",
            "Mining implications and association rules from binary data",
            "Classifying objects by shared attributes in data analysis",
        ],
        references: [
            "Ganter, Two Basic Algorithms in Concept Analysis, 1984",
            "Ganter and Wille, Formal Concept Analysis: Mathematical Foundations, 1999",
            "Kuznetsov and Makhalova, Concept Learning in Data Analysis, 2020",
        ],
        workedExample:
            "With attributes a, b, c, d and an extent of all five objects, the common intent is empty, so the first concept is (all, ∅). Trying a closes to {a} with extent {o1, o2, o5}; it agrees above index 0 vacuously, so it becomes the next concept. From {c, d}, trying b closes to all four attributes and agrees above index 1 on c and d, ending the enumeration at the top concept.",
    },
};

export default module;
