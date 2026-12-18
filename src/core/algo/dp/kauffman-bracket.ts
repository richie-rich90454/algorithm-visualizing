/**
 * kauffman-bracket.ts - Kauffman bracket and Jones polynomial
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A knot diagram is given as a planar diagram code: each crossing lists the
 * four arc labels around it in cyclic order. At every crossing there are two
 * ways to smooth the strands, called A and B. For one choice at every crossing
 * the smoothed diagram is a disjoint union of loops, and the Kauffman bracket
 * is the state sum
 *
 *   <D> = sum over states of A^(#A - #B) * (-A^2 - A^-2)^(loops - 1).
 *
 * Dividing by the writhe gives a genuine knot invariant, the Jones polynomial.
 * The implementation expands the loop factor into a Laurent polynomial and
 * accumulates coefficients in a map keyed by the exponent of A.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^c * c * alpha(c)) for c crossings, once per state
 *   Space: O(c + e) for the union-find over arc labels
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A-smoothed crossings are BLUE (active), B-smoothed ones YELLOW (comparing).
 *   - Loop counts and accumulated terms are GREEN (sorted) when positive and
 *     RED (error) when negative.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The bracket is invariant under Reidemeister moves II and III, and changes
 *     by a fixed factor under move I; the writhe correction removes that factor.
 *   - Every state contributes exactly one monomial per expansion of the loop
 *     factor, so the coefficient map is exact integer arithmetic.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Crossing = [number, number, number, number];

class DisjointSet {
    private readonly parent: number[];

    constructor(size: number) {
        this.parent = Array.from({ length: size }, (_, index) => index);
    }

    find(node: number): number {
        let root = node;
        while (this.parent[root] !== root) {
            root = this.parent[root] as number;
        }
        let walk = node;
        while (this.parent[walk] !== root) {
            const next = this.parent[walk] as number;
            this.parent[walk] = root;
            walk = next;
        }
        return root;
    }

    union(a: number, b: number): void {
        const rootA = this.find(a);
        const rootB = this.find(b);
        if (rootA !== rootB) {
            this.parent[rootB] = rootA;
        }
    }

    components(nodes: number[]): number {
        return new Set(nodes.map((node) => this.find(node))).size;
    }
}

function popcount(value: number): number {
    let count = 0;
    let rest = value;
    while (rest > 0) {
        count += rest & 1;
        rest >>= 1;
    }
    return count;
}

function binomial(n: number, k: number): number {
    if (k < 0 || k > n) {
        return 0;
    }
    let result = 1;
    for (let i = 0; i < k; i += 1) {
        result = (result * (n - i)) / (i + 1);
    }
    return Math.round(result);
}

function knotEdges(crossings: Crossing[]): VisualEdge[] {
    const seen = new Map<number, number[]>();
    crossings.forEach((ends, index) => {
        ends.forEach((label) => {
            const list = seen.get(label) ?? [];
            list.push(index);
            seen.set(label, list);
        });
    });
    const edges: VisualEdge[] = [];
    for (const [label, where] of seen) {
        if (where.length >= 2 && where[0] !== where[1]) {
            edges.push({
                id: `arc-${label}`,
                sourceId: `x-${where[0]}`,
                targetId: `x-${where[1]}`,
                label: String(label),
                state: "idle",
                directed: false,
            });
        }
    }
    return edges;
}

function knotNodes(crossings: Crossing[], mask: number, loopCount?: number): VisualEntity[] {
    const total = crossings.length;
    if (total === 0) {
        return [
            {
                id: "x-unknot",
                type: "node",
                label: "unknot",
                value: "O",
                state: "idle",
                x: 150,
                y: 120,
                width: 0,
                height: 0,
                metadata: { crossing: 0, smoothing: "A", loops: loopCount ?? 1 },
            },
        ];
    }
    return crossings.map((_, index) => {
        const isA = ((mask >> index) & 1) === 0;
        const angle = (2 * Math.PI * index) / Math.max(1, total) - Math.PI / 2;
        const state: EntityState = isA ? "active" : "comparing";
        return {
            id: `x-${index}`,
            type: "node",
            label: isA ? `A${index}` : `B${index}`,
            value: isA ? "A" : "B",
            state,
            x: 150 + 130 * Math.cos(angle),
            y: 120 + 130 * Math.sin(angle),
            width: 0,
            height: 0,
            metadata: {
                crossing: index,
                smoothing: isA ? "A" : "B",
                loops: loopCount ?? 0,
            },
        };
    });
}

function polynomialNodes(poly: Map<number, number>, prefix: string): VisualEntity[] {
    const entries = [...poly.entries()]
        .filter(([, coefficient]) => coefficient !== 0)
        .sort((a, b) => a[0] - b[0]);
    return entries.map(([exponent, coefficient], index) => ({
        id: `${prefix}-${exponent}`,
        type: "node" as const,
        label: `A^${exponent}: ${coefficient}`,
        value: coefficient,
        state: (coefficient > 0 ? "sorted" : "error") as EntityState,
        x: 60 + index * 110,
        y: 80,
        width: 0,
        height: 0,
        metadata: { exponent, coefficient },
    }));
}

function polynomialEdges(poly: Map<number, number>, prefix: string): VisualEdge[] {
    const entries = [...poly.entries()]
        .filter(([, coefficient]) => coefficient !== 0)
        .sort((a, b) => a[0] - b[0]);
    const edges: VisualEdge[] = [];
    for (let index = 1; index < entries.length; index += 1) {
        edges.push({
            id: `${prefix}-e-${index}`,
            sourceId: `${prefix}-${entries[index - 1]?.[0]}`,
            targetId: `${prefix}-${entries[index]?.[0]}`,
            label: "",
            state: "idle",
            directed: false,
        });
    }
    return edges;
}

function polynomialPairs(poly: Map<number, number>): Array<[number, number]> {
    return [...poly.entries()]
        .filter(([, coefficient]) => coefficient !== 0)
        .sort((a, b) => a[0] - b[0]);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pd?: number[][]; writhe?: number } | null) ?? {};
    const rawPd = Array.isArray(task.pd)
        ? task.pd
        : [
              [1, 4, 2, 5],
              [3, 6, 4, 1],
              [5, 2, 6, 3],
          ];
    const crossings: Crossing[] = rawPd.slice(0, 8).map((entry, index) => {
        const ends = Array.isArray(entry) ? entry : [];
        return [
            Number(ends[0] ?? 4 * index + 1),
            Number(ends[1] ?? 4 * index + 2),
            Number(ends[2] ?? 4 * index + 3),
            Number(ends[3] ?? 4 * index + 4),
        ] as Crossing;
    });
    const writhe = Number.isFinite(task.writhe) ? Number(task.writhe) : 3;
    const labels = [...new Set(crossings.flat())];
    const labelIndex = new Map(labels.map((label, index) => [label, index]));
    const states = 1 << crossings.length;
    const poly = new Map<number, number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: knotNodes(crossings, 0),
        edges: knotEdges(crossings),
        description: `Planar diagram with ${crossings.length} crossings; each crossing lists four arc labels in cyclic order.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { crossings: crossings.length, states },
    };
    step += 1;

    for (let mask = 0; mask < states; mask += 1) {
        const bCount = popcount(mask);
        const aCount = crossings.length - bCount;

        yield {
            stepNumber: step,
            entities: knotNodes(crossings, mask),
            edges: knotEdges(crossings),
            description: `State ${mask + 1} of ${states}: choose A or B at every crossing.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { state: mask, a: aCount, b: bCount },
        };
        step += 1;

        const pairings: string[] = [];
        const dsu = new DisjointSet(labels.length);
        crossings.forEach(([a, b, c, d], index) => {
            const isA = ((mask >> index) & 1) === 0;
            const first = isA ? [b, c] : [a, b];
            const second = isA ? [d, a] : [c, d];
            pairings.push(
                `${isA ? "A" : "B"}${index}: (${first[0]},${first[1]}) (${second[0]},${second[1]})`,
            );
            dsu.union(labelIndex.get(first[0]) ?? 0, labelIndex.get(first[1]) ?? 0);
            dsu.union(labelIndex.get(second[0]) ?? 0, labelIndex.get(second[1]) ?? 0);
        });

        yield {
            stepNumber: step,
            entities: knotNodes(crossings, mask),
            edges: knotEdges(crossings),
            description:
                pairings.length === 0
                    ? "No crossings: the diagram is a single loop."
                    : `Smooth every crossing: ${pairings.join("; ")}.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: { state: mask, pairings },
        };
        step += 1;

        const loopCount =
            crossings.length === 0 ? 1 : dsu.components(labels.map((_, index) => index));

        yield {
            stepNumber: step,
            entities: knotNodes(crossings, mask, loopCount),
            edges: knotEdges(crossings),
            description: `The smoothed diagram has ${loopCount} loop${loopCount === 1 ? "" : "s"}.`,
            codeLineNumber: 3,
            layout: "graph",
            meta: { state: mask, loops: loopCount },
        };
        step += 1;

        const loopFactor = loopCount - 1;
        const exponentBase = aCount - bCount;
        const terms: Array<[number, number]> = [];
        for (let k = 0; k <= loopFactor; k += 1) {
            const coefficient = (loopFactor % 2 === 0 ? 1 : -1) * binomial(loopFactor, k);
            const exponent = exponentBase + 4 * k - 2 * loopFactor;
            terms.push([exponent, coefficient]);
        }
        const termText = terms
            .map(([exponent, coefficient]) => `${coefficient}*A^${exponent}`)
            .join(" + ");

        yield {
            stepNumber: step,
            entities: knotNodes(crossings, mask, loopCount),
            edges: knotEdges(crossings),
            description: `Term: A^(${aCount}-${bCount}) * (-A^2 - A^-2)^${loopFactor} = ${termText}.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: {
                state: mask,
                loops: loopCount,
                terms: terms.map(([exponent, coefficient]) => [exponent, coefficient]),
            },
        };
        step += 1;

        for (const [exponent, coefficient] of terms) {
            poly.set(exponent, (poly.get(exponent) ?? 0) + coefficient);
        }

        yield {
            stepNumber: step,
            entities: polynomialNodes(poly, "bracket"),
            edges: polynomialEdges(poly, "bracket"),
            description: `Accumulated bracket now has ${polynomialPairs(poly).length} nonzero term(s).`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { state: mask, bracket: polynomialPairs(poly) },
        };
        step += 1;
    }

    const sign = writhe % 2 === 0 ? 1 : -1;
    const shift = -3 * writhe;
    const jones = new Map<number, number>();
    for (const [exponent, coefficient] of poly) {
        jones.set(exponent + shift, (jones.get(exponent + shift) ?? 0) + sign * coefficient);
    }

    yield {
        stepNumber: step,
        entities: polynomialNodes(jones, "jones"),
        edges: polynomialEdges(jones, "jones"),
        description: `Normalize by the writhe ${writhe}: multiply by (-A^3)^(-${writhe}) = ${sign}*A^${shift}.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: { writhe, shift, sign, jones: polynomialPairs(jones) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: polynomialNodes(jones, "jones"),
        edges: polynomialEdges(jones, "jones"),
        description: `Done: the Jones polynomial is ${
            polynomialPairs(jones)
                .map(([exponent, coefficient]) => `${coefficient}*A^${exponent}`)
                .join(" + ") || "0"
        }, with A = t^(-1/4).`,
        codeLineNumber: 6,
        layout: "graph",
        meta: { bracket: polynomialPairs(poly), jones: polynomialPairs(jones) },
    };
}

const module: AlgorithmModule = {
    id: "kauffman-bracket",
    name: "Kauffman Bracket (Jones Polynomial)",
    category: "dynamic-programming",
    complexity: { time: "O(2^c\u00b7c\u00b7\u03b1(c))", space: "O(c + e)" },
    defaultInput: {
        pd: [
            [1, 4, 2, 5],
            [3, 6, 4, 1],
            [5, 2, 6, 3],
        ],
        writhe: 3,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set up the crossing list and the arc labels",
        "for every state, choose A or B at each crossing and add its term to the bracket",
        "smooth each crossing: A pairs (b,c),(d,a); B pairs (a,b),(c,d)",
        "union the paired arcs and count the loops",
        "term <- A^(#A - #B) * (-A^2 - A^-2)^(loops - 1)",
        "normalize: f <- (-A^3)^(-writhe) * bracket",
        "done: f is the Jones polynomial in A",
    ],
    education: {
        intuition:
            "Knot invariants are hard to define directly because the same knot has infinitely many diagrams. Kauffman's bracket sidesteps this: at each crossing, replace the crossing by one of two simple smoothings, weight the choice by A or A inverse, and weight each resulting loop. Summing over all choices gives a polynomial that barely changes when the diagram is redrawn. A final correction by the writhe turns it into the Jones polynomial.",
        invariants: [
            "Each state is a complete choice of A or B smoothing at every crossing.",
            "The number of loops in a state is the number of connected components of the arc labels after unioning the smoothing pairs.",
            "The exponent contributed by a state is (#A - #B) plus the exponents from expanding the loop factor.",
        ],
        correctness:
            "The state sum is a finite exact sum, so evaluating every state and expanding the loop factor enumerates every term with the correct multiplicity. The Kauffman bracket is invariant under Reidemeister moves II and III and changes under move I by a factor of -A^3 (or its inverse) depending on the sign of the curl. Multiplying by (-A^3)^(-writhe) cancels that factor for any diagram of the knot, so the normalized polynomial is a knot invariant.",
        complexityRationale:
            "There are 2^c states for c crossings. Each state performs two union operations per crossing plus a component count, which costs O(c*alpha(c)) with an inverse-Ackermann union-find. The polynomial map holds O(c) distinct exponents per state, and space is linear in the crossings and arcs.",
        uses: [
            "Distinguishing knots and links that other invariants cannot separate",
            "Testing whether two diagrams represent the same knot up to mirror image",
            "A gateway to quantum invariants and topological quantum computing",
        ],
        references: [
            "Kauffman, 'State models and the Jones polynomial', Topology (1987)",
            "Jones, 'A polynomial invariant for knots via von Neumann algebras', Bulletin of the American Mathematical Society (1985)",
            "Lickorish, An Introduction to Knot Theory, Springer (1997)",
        ],
        workedExample:
            "For the trefoil diagram with three crossings, the eight states have loop counts between 1 and 3. The state sum is A^-7 - A^-3 - A^5. The writhe-3 normalization multiplies by (-A^3)^-3 = -A^-9, giving -A^-16 + A^-12 + A^-4. With A = t^(-1/4) this is -t^4 + t^3 + t, the Jones polynomial of the trefoil; its mirror swaps t with t^-1.",
    },
};

export default module;
