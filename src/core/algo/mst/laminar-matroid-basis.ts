/**
 * laminar-matroid-basis.ts – Minimum-Weight Basis of a Laminar Matroid
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A laminar family is a collection of sets in which any two are either nested
 * or disjoint, so it forms a tree of containment. Give each set a capacity and
 * you get a matroid: an element set is independent when every family member
 * holds at most its capacity of chosen elements.
 *
 * Matroids make the greedy algorithm exact:
 *
 *   1. Sort elements by increasing weight.
 *   2. Accept an element when every set containing it still has free capacity.
 *   3. Otherwise reject it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n + n · depth) for n elements and containment depth
 *   Space: O(n + |sets|)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The containment tree is drawn with the tree layout.
 *   - Set nodes show "id count/capacity"; element nodes show "id wWeight".
 *   - The element under test is YELLOW, accepted elements GREEN, rejected RED.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface SetNode {
    id: string;
    parent: string | null;
    capacity: number;
}

interface Element {
    id: string;
    weight: number;
    leaf: string;
}

const DEFAULT_SETS: SetNode[] = [
    { id: "R", parent: null, capacity: 3 },
    { id: "L", parent: "R", capacity: 2 },
    { id: "Q", parent: "R", capacity: 2 },
    { id: "LL", parent: "L", capacity: 1 },
    { id: "QQ", parent: "Q", capacity: 1 },
];

const DEFAULT_ELEMENTS: Element[] = [
    { id: "a", weight: 1, leaf: "LL" },
    { id: "b", weight: 2, leaf: "L" },
    { id: "c", weight: 3, leaf: "QQ" },
    { id: "d", weight: 4, leaf: "Q" },
    { id: "e", weight: 5, leaf: "R" },
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { sets?: SetNode[]; elements?: Element[] } | null) ?? {};
    const sets: SetNode[] = (task.sets ?? DEFAULT_SETS).map((set, index) => ({
        id: String(set.id ?? `S${index}`),
        parent: set.parent === null || set.parent === undefined ? null : String(set.parent),
        capacity: Math.max(0, Math.floor(Number(set.capacity) || 0)),
    }));
    const elements: Element[] = (task.elements ?? DEFAULT_ELEMENTS).map((element, index) => ({
        id: String(element.id ?? `e${index}`),
        weight: Number(element.weight) || 0,
        leaf: String(element.leaf ?? sets[0]?.id ?? ""),
    }));

    const byId = new Map(sets.map((set) => [set.id, set]));
    const parentOf = new Map<string, string | null>();
    for (const set of sets) {
        parentOf.set(set.id, set.parent && byId.has(set.parent) ? set.parent : null);
    }

    /** The chain from an element's leaf up to the root, cycle-safe. */
    const chainOf = (leaf: string): string[] => {
        const chain: string[] = [];
        const seen = new Set<string>();
        let cursor: string | null = byId.has(leaf) ? leaf : (sets[0]?.id ?? null);
        while (cursor && !seen.has(cursor)) {
            seen.add(cursor);
            chain.push(cursor);
            cursor = parentOf.get(cursor) ?? null;
        }
        return chain;
    };

    const capacity = new Map(sets.map((set) => [set.id, set.capacity]));
    const count = new Map<string, number>(sets.map((set) => [set.id, 0]));
    const states = new Map<string, EntityState>();

    const depth = (id: string): number => chainOf(id).length;

    const entities = (): VisualEntity[] => {
        const out: VisualEntity[] = [];
        const ordered = [...sets].sort((x, y) => depth(y.id) - depth(x.id) || x.id.localeCompare(y.id));
        for (const set of ordered) {
            const parent = parentOf.get(set.id) ?? null;
            out.push({
                id: `set-${set.id}`,
                type: "node",
                label: `${set.id} ${count.get(set.id) ?? 0}/${set.capacity}`,
                value: count.get(set.id) ?? 0,
                state: states.get(`set-${set.id}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    parentId: parent ? `set-${parent}` : "root",
                    capacity: set.capacity,
                    count: count.get(set.id) ?? 0,
                },
            });
        }
        elements.forEach((element, index) => {
            out.push({
                id: `elem-${index}`,
                type: "node",
                label: `${element.id} w${element.weight}`,
                value: element.weight,
                state: states.get(`elem-${index}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    parentId: byId.has(element.leaf) ? `set-${element.leaf}` : "root",
                    weight: element.weight,
                },
            });
        });
        return out;
    };

    const edges = (): VisualEdge[] => {
        const out: VisualEdge[] = [];
        for (const set of sets) {
            const parent = parentOf.get(set.id);
            if (parent) {
                out.push({
                    id: `edge-set-${parent}-${set.id}`,
                    sourceId: `set-${parent}`,
                    targetId: `set-${set.id}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
        elements.forEach((element, index) => {
            if (byId.has(element.leaf)) {
                out.push({
                    id: `edge-elem-${element.leaf}-${index}`,
                    sourceId: `set-${element.leaf}`,
                    targetId: `elem-${index}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        });
        return out;
    };

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: entities(),
            edges: edges(),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    const snapshotCounts = (): Record<string, number> =>
        Object.fromEntries(sets.map((set) => [set.id, count.get(set.id) ?? 0]));

    if (elements.length === 0 || sets.length === 0) {
        yield snap("No elements or no sets – the laminar matroid is empty.", 0, {
            accepted: 0,
            totalWeight: 0,
        });
        return;
    }

    yield snap(
        `Laminar family of ${sets.length} nested sets and ${elements.length} elements – every count starts at 0.`,
        0,
        { accepted: 0, totalWeight: 0, counts: snapshotCounts() },
    );

    const order = elements
        .map((element, index) => ({ element, index }))
        .sort((x, y) => x.element.weight - y.element.weight || x.element.id.localeCompare(y.element.id));

    const accepted: number[] = [];
    let totalWeight = 0;

    for (const { element, index } of order) {
        const chain = chainOf(element.leaf);
        states.set(`elem-${index}`, "comparing");
        for (const id of chain) {
            states.set(`set-${id}`, "comparing");
        }
        yield snap(
            `Consider ${element.id} (weight ${element.weight}): contained in ${chain.join(" ⊂ ")}.`,
            1,
            { accepted: accepted.length, totalWeight, counts: snapshotCounts() },
        );

        const fits = chain.every((id) => (count.get(id) ?? 0) < (capacity.get(id) ?? Infinity));
        if (fits) {
            for (const id of chain) {
                count.set(id, (count.get(id) ?? 0) + 1);
                states.set(`set-${id}`, "sorted");
            }
            states.set(`elem-${index}`, "sorted");
            accepted.push(index);
            totalWeight += element.weight;
            yield snap(
                `Accept ${element.id}: every containing set still has free capacity.`,
                2,
                { accepted: accepted.length, totalWeight, counts: snapshotCounts() },
            );
        } else {
            states.set(`elem-${index}`, "error");
            const full = chain.filter((id) => (count.get(id) ?? 0) >= (capacity.get(id) ?? Infinity));
            for (const id of full) {
                states.set(`set-${id}`, "error");
            }
            yield snap(
                `Reject ${element.id}: set${full.length > 1 ? "s" : ""} ${full.join(", ")} already at capacity.`,
                3,
                { accepted: accepted.length, totalWeight, counts: snapshotCounts() },
            );
        }
    }

    yield snap(
        `Every element has been tested – ${accepted.length} accepted so far.`,
        4,
        { accepted: accepted.length, totalWeight, counts: snapshotCounts() },
    );

    yield snap(
        `Done – minimum-weight basis of ${accepted.length} elements with total weight ${totalWeight}.`,
        5,
        { accepted: accepted.length, totalWeight, counts: snapshotCounts() },
    );
}

const module: AlgorithmModule = {
    id: "laminar-matroid-basis",
    name: "Laminar Matroid Basis",
    category: "mst",
    complexity: { time: "O(n log n + n · depth)", space: "O(n + |sets|)" },
    defaultInput: { sets: DEFAULT_SETS, elements: DEFAULT_ELEMENTS },
    visualType: "tree",
    run,
    pseudocode: [
        "initialize: sort elements by increasing weight, all set counts zero",
        "for element e: list the sets whose membership contains e",
        "if every such set has count < capacity: accept e and increment them",
        "otherwise reject e: some containing set is already full",
        "continue through the sorted list",
        "done: accepted elements form a minimum-weight basis of the laminar matroid",
    ],
    education: {
        intuition:
            "Nested budgets appear whenever a resource is shared hierarchically: a department budget contains team budgets, which contain individual limits. Choosing the cheapest items that fit every level is exactly the laminar matroid basis problem. Since the constraints are nested, an item's feasibility depends only on the chain of sets above it, and greedy by weight is optimal.",
        invariants: [
            "Each set's count never exceeds its capacity.",
            "An element is accepted exactly when every set on its root chain has room.",
            "Rejected elements could not be added without violating some capacity.",
        ],
        correctness:
            "Laminar-capacity families satisfy the matroid exchange axiom, so the set system is a matroid. For any matroid, the greedy algorithm over nondecreasing weights yields a minimum-weight basis: an exchange argument swaps the first differing element of the greedy basis and an optimal basis without increasing weight. The chain check is precisely the independence oracle, so the accepted set is a basis of minimum weight.",
        complexityRationale:
            "Sorting n elements is O(n log n). For each element the chain has at most the depth of the containment tree, so checking and updating is O(depth), for O(n · depth) total. Storage is one entry per element and per set.",
        uses: [
            "Hierarchical budget and quota allocation",
            "Scheduling with nested resource limits",
            "A compact example of a matroid that is not graphic",
        ],
        references: [
            "J. Edmonds, Matroids and the Greedy Algorithm, Mathematical Programming, 1971",
            "J. Oxley, Matroid Theory, Oxford University Press, laminar matroids",
        ],
        workedExample:
            "Sets R(3) ⊃ L(2) ⊃ LL(1) and R ⊃ Q(2) ⊃ QQ(1), with elements a(1,LL), b(2,L), c(3,QQ), d(4,Q), e(5,R). Greedy accepts a, b, c and fills R to 3. Both d and e are rejected because R is full, even though Q still has room for d. The basis has weight 6.",
    },
};

export default module;
