/**
 * formal-concept-analysis.ts - Concept Lattice by Close-by-One
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A formal context is a triple (G, M, I): a set of objects G, a set of
 * attributes M, and an incidence relation I saying which object has which
 * attribute. Two derivation operators flip between the two sides:
 *
 *     A' = { m in M : every g in A has m }        for A subset of G
 *     B' = { g in G : g has every m in B }        for B subset of M
 *
 * A formal concept is a pair (A, B) with A' = B and B' = A. The extent A is a
 * closed set of objects and the intent B is a closed set of attributes. Concepts
 * ordered by inclusion of extents form the concept lattice.
 *
 * The Close-by-One (CbO) algorithm enumerates every concept exactly once. From
 * a concept (A, B) it tries adding one attribute j not in B, closes the result,
 * and recurses only when j is the smallest attribute that the closure adds.
 * That canonical test is what prevents the same concept from being reached
 * through several different attribute orders.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|G| * |M| * number of concepts) in the worst case
 *   Space: O(|G| + |M|) plus the recursion stack, one concept at a time
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Objects in the current extent are GREEN (visited).
 *   - Attributes in the current intent are YELLOW (comparing).
 *   - The candidate attribute being closed is BLUE (active).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";

interface Task {
    objects?: unknown;
    attributes?: unknown;
    relation?: unknown;
}

const DEFAULT_OBJECTS = ["o1", "o2", "o3", "o4"];
const DEFAULT_ATTRIBUTES = ["a", "b", "c", "d", "e"];
const DEFAULT_RELATION: Array<[string, string]> = [
    ["o1", "a"],
    ["o1", "b"],
    ["o2", "a"],
    ["o2", "c"],
    ["o3", "b"],
    ["o3", "c"],
    ["o4", "a"],
    ["o4", "b"],
    ["o4", "d"],
    ["o4", "e"],
];

function readStrings(raw: unknown, fallback: string[]): string[] {
    if (!Array.isArray(raw)) {
        return fallback;
    }
    const values = raw.filter((value): value is string => typeof value === "string");
    return values.length > 0 ? [...new Set(values)] : fallback;
}

function readRelation(
    raw: unknown,
    objects: string[],
    attributes: string[],
): Array<[string, string]> {
    if (!Array.isArray(raw)) {
        return DEFAULT_RELATION.filter(([o, a]) => objects.includes(o) && attributes.includes(a));
    }
    const pairs: Array<[string, string]> = [];
    for (const item of raw) {
        if (Array.isArray(item) && typeof item[0] === "string" && typeof item[1] === "string") {
            pairs.push([item[0], item[1]]);
        }
    }
    return pairs;
}

function popcount(mask: number): number {
    let count = 0;
    for (let m = mask; m !== 0; m &= m - 1) {
        count += 1;
    }
    return count;
}

function lowestBit(mask: number): number {
    if (mask === 0) {
        return -1;
    }
    let index = 0;
    while ((mask & (1 << index)) === 0) {
        index += 1;
    }
    return index;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const objects = readStrings(task.objects, DEFAULT_OBJECTS);
    const attributes = readStrings(task.attributes, DEFAULT_ATTRIBUTES);
    const relation = readRelation(task.relation, objects, attributes);
    const n = objects.length;
    const m = attributes.length;
    const objectIndex = new Map(objects.map((id, i) => [id, i]));
    const attributeIndex = new Map(attributes.map((id, j) => [id, j]));

    const objectHasAttribute = attributes.map(() => 0);
    const relationPairs: Array<[number, number]> = [];
    const seenPairs = new Set<string>();
    for (const [object, attribute] of relation) {
        const i = objectIndex.get(object);
        const j = attributeIndex.get(attribute);
        if (i === undefined || j === undefined) {
            continue;
        }
        const pairKey = `${i}|${j}`;
        if (seenPairs.has(pairKey)) {
            continue;
        }
        seenPairs.add(pairKey);
        objectHasAttribute[j] |= 1 << i;
        relationPairs.push([i, j]);
    }

    const full = (1 << n) - 1;
    const allAttributes = (1 << m) - 1;

    const intentOf = (extent: number): number => {
        let intent = 0;
        for (let j = 0; j < m; j += 1) {
            if ((objectHasAttribute[j] & extent) === extent) {
                intent |= 1 << j;
            }
        }
        return intent;
    };
    const extentOf = (intent: number): number => {
        let extent = full;
        for (let j = 0; j < m; j += 1) {
            if ((intent & (1 << j)) !== 0) {
                extent &= objectHasAttribute[j] as number;
            }
        }
        return extent;
    };
    const names = (mask: number, labels: string[]): string[] =>
        labels.filter((_, i) => (mask & (1 << i)) !== 0);

    const entities = [
        ...objects.map((id) => ({
            id: `obj-${id}`,
            type: "node" as const,
            label: id,
            value: id,
            state: "unvisited" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "object" },
        })),
        ...attributes.map((id) => ({
            id: `attr-${id}`,
            type: "node" as const,
            label: id,
            value: id,
            state: "unvisited" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "attribute" },
        })),
    ];
    const edges = relationPairs.map(([i, j]) => ({
        id: `edge-${objects[i]}-${attributes[j]}`,
        sourceId: `obj-${objects[i]}`,
        targetId: `attr-${attributes[j]}`,
        label: "",
        state: "idle" as EntityState,
        directed: false,
    }));

    const concepts: Array<{ extent: number; intent: number }> = [];
    let step = 0;
    let frameBudget = 170;

    const snap = (
        extent: number,
        intent: number,
        candidate: number,
        line: number,
        description: string,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame | null => {
        if (frameBudget <= 0) {
            return null;
        }
        frameBudget -= 1;
        return {
            stepNumber: step++,
            entities: entities.map((entity) => {
                const isObject = entity.metadata["kind"] === "object";
                const index = isObject
                    ? objectIndex.get(entity.label)
                    : attributeIndex.get(entity.label);
                let state: EntityState = "unvisited";
                if (index !== undefined) {
                    if (isObject && (extent & (1 << index)) !== 0) {
                        state = "visited";
                    }
                    if (!isObject && (intent & (1 << index)) !== 0) {
                        state = "comparing";
                    }
                    if (!isObject && index === candidate) {
                        state = "active";
                    }
                }
                return { ...entity, state };
            }),
            edges: edges.map((edge) => {
                const o = objectIndex.get(edge.sourceId.replace("obj-", "")) ?? 0;
                const a = attributeIndex.get(edge.targetId.replace("attr-", "")) ?? 0;
                const inRelation =
                    (extent & (1 << o)) !== 0 && ((intent | (1 << candidate)) & (1 << a)) !== 0;
                return { ...edge, state: inRelation ? "active" : "idle" };
            }),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                extent: names(extent, objects),
                intent: names(intent, attributes),
                concepts: concepts.length,
                ...extra,
            },
        };
    };

    const frames: VisualFrame[] = [];
    const emit = (frame: VisualFrame | null): void => {
        if (frame) {
            frames.push(frame);
        }
    };

    emit(
        snap(
            0,
            0,
            -1,
            0,
            `Read a formal context with ${n} object(s), ${m} attribute(s), and ${relationPairs.length} incidence pair(s).`,
            { objects: n, attributes: m, incidences: relationPairs.length },
        ),
    );

    const topExtent = full;
    const topIntent = intentOf(topExtent);
    emit(
        snap(
            topExtent,
            topIntent,
            -1,
            1,
            `Close all objects: the top concept has intent {${names(topIntent, attributes).join(", ")}}.`,
        ),
    );

    const visit = (extent: number, intent: number, start: number): void => {
        concepts.push({ extent, intent });
        emit(
            snap(
                extent,
                intent,
                -1,
                2,
                `Emit concept ${concepts.length}: extent {${names(extent, objects).join(", ")}} and intent {${names(intent, attributes).join(", ")}}.`,
            ),
        );

        emit(
            snap(
                extent,
                intent,
                -1,
                3,
                `Try each attribute outside the intent, starting at index ${start}.`,
            ),
        );

        for (let j = start; j < m; j += 1) {
            if ((intent & (1 << j)) !== 0) {
                continue;
            }
            const nextIntent = intent | (1 << j);
            const nextExtent = extentOf(nextIntent);
            const closedIntent = intentOf(nextExtent);
            emit(
                snap(
                    nextExtent,
                    closedIntent,
                    j,
                    4,
                    `Add ${attributes[j]}: extent shrinks to {${names(nextExtent, objects).join(", ")}} and closes to intent {${names(closedIntent, attributes).join(", ")}}.`,
                    { candidate: attributes[j] as string },
                ),
            );
            const added = closedIntent & ~intent;
            if (lowestBit(added) === j) {
                emit(
                    snap(
                        nextExtent,
                        closedIntent,
                        j,
                        5,
                        `${attributes[j]} is the smallest new attribute, so recurse without duplicates.`,
                    ),
                );
                visit(nextExtent, closedIntent, j + 1);
            }
        }
    };

    visit(topExtent, topIntent, 0);

    const conceptStrings = concepts.map(
        ({ extent, intent }) =>
            `${names(extent, objects).join(",")}|${names(intent, attributes).join(",")}`,
    );
    const final: VisualFrame = {
        stepNumber: step++,
        entities: entities.map((entity) => ({ ...entity, state: "sorted" as EntityState })),
        edges: edges.map((edge) => ({ ...edge, state: "idle" as EntityState })),
        description: `Done: the context has ${concepts.length} formal concept(s).`,
        codeLineNumber: 6,
        layout: "graph",
        meta: {
            conceptCount: concepts.length,
            concepts: conceptStrings,
        },
    };
    frames.push(final);
    for (const frame of frames) {
        yield frame;
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of a table of objects versus attributes with check marks. A concept is a maximal rectangle of check marks: pick some objects, take every attribute they share, then take every object that has all of those attributes. You are back where you started, but with a closed pair. The collection of all such pairs, ordered by inclusion, is the concept lattice, and Close-by-One walks it depth first without repeats.",
        invariants: [
            "Every emitted pair is closed: its intent is exactly the attributes shared by its extent.",
            "Every extent is exactly the objects that have all attributes in the matching intent.",
            "The canonical test (the smallest added attribute equals the candidate) visits each concept exactly once.",
        ],
        correctness:
            "For a concept (A, B) and an attribute j outside B, let (A2, B2) be the closure of B plus j. Any concept that extends (A, B) and contains j must contain (A2, B2). The algorithm recurses into (A2, B2) only when j is the smallest attribute in B2 minus B, so each concept is reached from exactly one predecessor, namely the one that removes its smallest new attribute. The search starts at the largest closed pair, follows every valid extension, and therefore lists every closed pair once.",
        complexityRationale:
            "Closing a set costs O(|G| * |M|) in the worst case because each attribute is intersected with an object bitmask. Each concept performs one such closure per candidate attribute, and the number of concepts can be exponential in the input size, so the total is proportional to concepts times objects times attributes. Only the current extent, intent, and recursion path are stored.",
        uses: [
            "Building concept lattices for knowledge representation and ontology engineering",
            "Mining frequent closed itemsets and association rules",
            "Grouping software features or documents by shared attributes",
            "Analyzing gene expression data as object-attribute tables",
        ],
        references: [
            "R. Wille, Restructuring lattice theory: an approach based on hierarchies of concepts, 1982",
            "B. Ganter and S. Obiedkov, Conceptual Exploration, Springer, 2016",
            "S. O. Kuznetsov, Learning of simple conceptual graphs from positive and negative examples, 1999",
        ],
        workedExample:
            "On the context with objects o1, o2, o3 and attributes a, b where o1 has a and b, o2 has a, and o3 has b, the top concept is ({o1, o2, o3}, {}). Adding a closes to ({o1, o2}, {a}); adding b closes to ({o1, o3}, {b}). The bottom concept ({o1}, {a, b}) appears once, reached by adding the smaller missing attribute.",
    },
    id: "formal-concept-analysis",
    name: "Formal Concept Analysis",
    category: "graph",
    complexity: { time: "O(|G| * |M| * concepts)", space: "O(|G| + |M|)" },
    defaultInput: {
        objects: DEFAULT_OBJECTS,
        attributes: DEFAULT_ATTRIBUTES,
        relation: DEFAULT_RELATION,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read objects, attributes, and the incidence relation",
        "close the full object set to get the top concept",
        "emit the concept (extent, intent)",
        "for each attribute j outside the intent, from the start index",
        "compute the extent of intent plus j and close its intent",
        "recurse only when j is the smallest added attribute",
        "done: every formal concept was emitted exactly once",
    ],
};

export default module;
