/**
 * helly-property.ts - Helly Property of a Set Family
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A family of sets is Helly when every subfamily whose members intersect
 * pairwise also has a common element. The module builds the intersection
 * graph of the family - one node per set, one edge per nonempty intersection -
 * and then tests every subfamily: if all its pairs intersect, it computes the
 * total intersection and reports an empty one as a witness that the family is
 * not Helly. For finite families this exhaustive test is exact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^m · m^2 · e) for m sets over e elements
 *   Space: O(m^2 + e) for the graph and the set memberships
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Members of the subfamily under test are YELLOW (comparing).
 *   - Intersecting pairs are CYAN (path).
 *   - A witness subfamily with empty total intersection is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Families of intervals on a line are always Helly.
 *   - Families closed under intersection are always Helly.
 *   - A non-Helly family has a witness of at most m sets, and minimal
 *     witnesses can be large, so checking triples alone is not enough.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";

interface HellyInput {
    sets?: Record<string, string[]>;
}

const DEFAULT_SETS: Record<string, string[]> = {
    A: ["x", "y"],
    B: ["y", "z"],
    C: ["x", "z"],
    D: ["x", "y", "z"],
};
const MAX_SETS = 10;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HellyInput | null) ?? {};
    const raw = task.sets && typeof task.sets === "object" ? task.sets : DEFAULT_SETS;
    const labels = Object.keys(raw).sort();
    const members = new Map<string, Set<string>>();
    for (const label of labels) {
        const values = Array.isArray(raw[label]) ? raw[label].map(String) : [];
        members.set(label, new Set(values));
    }
    const m = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));

    const intersection = (a: number, b: number): string[] => {
        const left = members.get(labels[a] as string) as Set<string>;
        const right = members.get(labels[b] as string) as Set<string>;
        return [...left].filter((element) => right.has(element)).sort();
    };

    const edges: VisualEdge[] = [];
    for (let i = 0; i < m; i += 1) {
        for (let j = i + 1; j < m; j += 1) {
            const common = intersection(i, j);
            if (common.length === 0) continue;
            edges.push({
                id: `edge-${i}-${j}`,
                sourceId: `node-${labels[i]}`,
                targetId: `node-${labels[j]}`,
                label: common.join(""),
                state: "path",
                directed: false,
            });
        }
    }

    let currentMask = 0;
    const witnesses: number[] = [];
    let step = 0;

    const labelOf = (mask: number): string => labels.filter((_, i) => (mask >> i) & 1).join("");

    const stateOf = (i: number): EntityState => {
        const inMask = ((currentMask >> i) & 1) === 1;
        if (witnesses.some((mask) => (mask >> i) & 1) && inMask) return "error";
        if (inMask) return "comparing";
        return "unvisited";
    };

    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: labels.map((label, i) => ({
            id: `node-${label}`,
            type: "node" as const,
            label: `${label}{${[...(members.get(label) as Set<string>)].join(",")}}`,
            value: label,
            state: stateOf(i),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { size: (members.get(label) as Set<string>).size },
        })),
        edges: edges.map((edge) => {
            const [a, b] = edge.id.replace("edge-", "").split("-").map(Number) as [number, number];
            const inside = ((currentMask >> a) & 1) === 1 && ((currentMask >> b) & 1) === 1;
            return { ...edge, state: inside ? "active" : "path" } as VisualEdge;
        }),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const meta = (extra: Record<string, MetaValue> = {}): Record<string, MetaValue> => ({
        sets: m,
        pairs: edges.length,
        witnesses: witnesses.map(labelOf),
        helly: witnesses.length === 0,
        ...extra,
    });

    yield emit(
        `Read ${m} sets over ${new Set([...members.values()].flatMap((set) => [...set])).size} elements.`,
        0,
        meta(),
    );

    yield emit(
        `Intersection graph has ${edges.length} edges: ${edges.map((edge) => edge.label).join(", ") || "none"}.`,
        1,
        meta(),
    );

    if (m > MAX_SETS) {
        yield emit(
            `Input has ${m} sets; the exact subfamily enumeration is capped at ${MAX_SETS}.`,
            2,
            meta({ capped: true, helly: null }),
        );
        return;
    }

    for (let mask = 1; mask < 1 << m; mask += 1) {
        currentMask = mask;
        const selected = labels.filter((_, i) => (mask >> i) & 1);
        yield emit(
            `Consider subfamily ${labelOf(mask)} (${selected.length} sets).`,
            2,
            meta({ mask, size: selected.length }),
        );
        if (selected.length < 3) continue;

        const indices = selected.map((label) => index.get(label) as number);
        let pairwise = true;
        for (let a = 0; a < indices.length && pairwise; a += 1) {
            for (let b = a + 1; b < indices.length; b += 1) {
                if (intersection(indices[a] as number, indices[b] as number).length === 0) {
                    pairwise = false;
                    break;
                }
            }
        }
        yield emit(
            pairwise
                ? `Every pair in ${labelOf(mask)} intersects.`
                : `Some pair in ${labelOf(mask)} is disjoint; skip it.`,
            3,
            meta({ mask, pairwise }),
        );
        if (!pairwise) continue;

        const common = [...(members.get(selected[0] as string) as Set<string>)]
            .filter((element) =>
                selected.every((label) => (members.get(label) as Set<string>).has(element)),
            )
            .sort();
        yield emit(
            `Common intersection of ${labelOf(mask)} is {${common.join(",")}}.`,
            4,
            meta({
                mask,
                common: common.join(","),
            }),
        );

        if (common.length === 0) {
            witnesses.push(mask);
            yield emit(
                `${labelOf(mask)} intersects pairwise but has no common element: a witness.`,
                5,
                meta({ mask }),
            );
        }
    }

    currentMask = 0;
    yield emit(
        witnesses.length === 0
            ? "Every pairwise-intersecting subfamily has a common element: the family is Helly."
            : `The family is not Helly; witnesses: ${witnesses.map(labelOf).join(", ")}.`,
        6,
        meta({ count: witnesses.length }),
    );
}

const module: AlgorithmModule = {
    id: "helly-property",
    name: "Helly Property of a Set Family",
    category: "graph",
    complexity: { time: "O(2^m · m^2 · e)", space: "O(m^2 + e)" },
    defaultInput: { sets: DEFAULT_SETS },
    visualType: "graph",
    run,
    pseudocode: [
        "read the family of sets",
        "build the intersection graph of the family",
        "enumerate subfamilies as bitmasks",
        "test whether every pair in the subfamily intersects",
        "compute the common intersection of the subfamily",
        "report a witness when the common intersection is empty",
        "return Helly or the list of witnesses",
    ],
    education: {
        intuition:
            "Pairwise overlap is weaker than global overlap. Helly's theorem says that for intervals on a line - and for any family closed under intersection - pairwise overlap already forces a common point. For arbitrary sets it does not, and a witness subfamily shows exactly where the implication breaks.",
        invariants: [
            "An edge of the intersection graph exists exactly when the two sets share an element.",
            "A subfamily is examined only after every pair has been checked.",
            "A witness is pairwise intersecting and has an empty total intersection.",
        ],
        correctness:
            "The bitmask loop visits every subfamily. For a subfamily that is pairwise intersecting, the common intersection is computed from the first member and filtered by all others, which is exactly the definition. If it is empty the subfamily refutes the Helly property, and if no such subfamily exists then every pairwise-intersecting subfamily has a common element, which is the Helly property. Thus the final flag is exact.",
        complexityRationale:
            "There are 2^m subfamilies, each pairwise check does O(m^2) intersections of O(e) elements, and the common intersection costs O(m·e), giving O(2^m · m^2 · e) time. The intersection graph has O(m^2) edges and the memberships hold O(e) distinct elements.",
        uses: [
            "Recognizing Helly hypergraphs and chordal structure in databases",
            "Testing consistency of overlapping constraints or intervals",
            "Teaching why pairwise consistency is weaker than global consistency",
        ],
        references: [
            "Helly, Über Mengen konvexer Körper mit gemeinschaftlichen Punkten, Jahresbericht der DMV 1923",
            "Berge, Hypergraphs: Combinatorics of Finite Sets, Chapter 1",
            "Duchet, Hypergraphs, in Handbook of Combinatorics, Volume 1",
        ],
        workedExample:
            "With A = {x, y}, B = {y, z}, and C = {x, z}, every pair meets: A∩B = {y}, B∩C = {z}, and A∩C = {x}. But A∩B∩C is empty, so {A, B, C} is a witness and the family is not Helly. Adding D = {x, y, z} keeps the witness intact.",
    },
};

export default module;
