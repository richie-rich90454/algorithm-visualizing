/**
 * burt-constraint.ts – Burt's Constraint (Structural Holes)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Constraint measures how tightly a vertex's contacts close it in. For a
 * vertex i, p(i, j) is the share of i's ties invested in j. A tie is
 * constraining when j is also reachable indirectly through i's other
 * contacts, because then j offers little novel access. The formula
 *
 *     c(i, j) = ( p(i, j) + Σ_q p(i, q) · p(q, j) )^2
 *
 * squares the direct plus indirect investment, and c(i) sums that over i's
 * contacts. Low constraint means many structural holes; high constraint means
 * a redundant, closed neighborhood.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V · Δ^2) for maximum degree Δ
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex i being scored is YELLOW (comparing).
 *   - The contact j under inspection is ACTIVE (active).
 *   - Other contacts that carry indirect paths are BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - p(i, ·) sums to 1 over i's contacts, so each row is a distribution.
 *   - A vertex with no edges has constraint 0.
 *   - In a star with d leaves the center has constraint 1/d: no leaf is
 *     connected to any other.
 *   - In a complete graph every contact is maximally redundant.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const raw: Adjacency = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C", "D"],
        C: ["A", "B"],
        D: ["B", "E", "F"],
        E: ["D", "F"],
        F: ["D", "E"],
    };

    const neighbors = new Map<string, Set<string>>();
    for (const [from, targets] of Object.entries(raw)) {
        if (!neighbors.has(from)) {
            neighbors.set(from, new Set());
        }
        for (const to of targets) {
            if (from === to) {
                continue;
            }
            neighbors.get(from)?.add(to);
            if (!neighbors.has(to)) {
                neighbors.set(to, new Set());
            }
            neighbors.get(to)?.add(from);
        }
    }
    const labels = [...neighbors.keys()].sort();
    const undirected: Adjacency = {};
    for (const label of labels) {
        undirected[label] = [...(neighbors.get(label) ?? [])].sort();
    }
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(undirected);
    const byId = new Map(nodes.map((node) => [node.id, node]));

    const degree = new Map(labels.map((label) => [label, neighbors.get(label)?.size ?? 0]));
    const p = new Map<string, Map<string, number>>();
    for (const label of labels) {
        const row = new Map<string, number>();
        const d = degree.get(label) as number;
        if (d > 0) {
            for (const contact of neighbors.get(label) ?? []) {
                row.set(contact, 1 / d);
            }
        }
        p.set(label, row);
    }

    const reset = (): void => {
        for (const node of nodes) {
            node.state = "unvisited";
        }
        for (const edge of edges) {
            edge.state = "idle";
        }
    };
    const setNode = (label: string, state: EntityState): void => {
        const node = byId.get(`node-${label}`);
        if (node) {
            node.state = state;
        }
    };

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    reset();
    yield snap(
        `Read ${labels.length} vertices; degrees ${labels.map((v) => `${v}=${degree.get(v)}`).join(", ")}.`,
        0,
    );
    step += 1;

    const constraint = new Map<string, number>();

    for (const i of labels) {
        const contacts = [...(neighbors.get(i) ?? [])].sort();
        const di = degree.get(i) as number;
        reset();
        setNode(i, "comparing");
        for (const contact of contacts) {
            setNode(contact, "visited");
        }
        yield snap(
            di === 0
                ? `${i} is isolated: every p(${i}, j) is undefined and its constraint is 0.`
                : `Score ${i}: p(${i}, j) = 1/${di} for each of its ${di} contact(s).`,
            1,
            { vertex: i, degree: di },
        );
        step += 1;

        if (di === 0) {
            constraint.set(i, 0);
            reset();
            yield snap(`Constraint(${i}) = 0 because it has no contacts.`, 5, {
                vertex: i,
                constraint: 0,
            });
            step += 1;
            continue;
        }

        let total = 0;
        for (const j of contacts) {
            setNode(i, "comparing");
            setNode(j, "active");
            for (const q of contacts) {
                if (q !== j) {
                    setNode(q, "visited");
                }
            }
            for (const edge of edges) {
                const s = String(byId.get(edge.sourceId)?.value);
                const t = String(byId.get(edge.targetId)?.value);
                if ((s === i && t === j) || (s === j && t === i)) {
                    edge.state = "comparing";
                } else if (s === i || t === i) {
                    edge.state = "active";
                }
            }
            const direct = p.get(i)?.get(j) ?? 0;
            yield snap(`Contact ${j}: direct investment p(${i}, ${j}) = ${direct.toFixed(4)}.`, 2, {
                vertex: i,
                contact: j,
                direct,
            });
            step += 1;

            let indirect = 0;
            for (const q of contacts) {
                if (q === j) {
                    continue;
                }
                const piq = p.get(i)?.get(q) ?? 0;
                const pqj = p.get(q)?.get(j) ?? 0;
                indirect += piq * pqj;
            }
            yield snap(
                `Indirect investment through the other contacts: ${indirect.toFixed(4)}.`,
                3,
                { vertex: i, contact: j, indirect },
            );
            step += 1;

            const cij = (direct + indirect) ** 2;
            total += cij;
            yield snap(
                `c(${i}, ${j}) = (${direct.toFixed(4)} + ${indirect.toFixed(4)})^2 = ${cij.toFixed(4)}.`,
                4,
                { vertex: i, contact: j, cij, runningTotal: total },
            );
            step += 1;
        }

        constraint.set(i, total);
        reset();
        setNode(i, "sorted");
        yield snap(`Constraint(${i}) = ${total.toFixed(4)}.`, 5, {
            vertex: i,
            constraint: total,
        });
        step += 1;
    }

    const average =
        labels.length === 0
            ? 0
            : labels.reduce((sum, label) => sum + (constraint.get(label) ?? 0), 0) / labels.length;
    reset();
    yield snap(
        `Done: average constraint ${average.toFixed(4)} across ${labels.length} vertices.`,
        6,
        {
            average,
            constraints: Object.fromEntries(
                labels.map((label) => [label, constraint.get(label) ?? 0]),
            ),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A contact is constraining when you have no other way to reach the people it reaches. Burt's measure formalizes that: split your attention evenly across contacts, then for each contact add the indirect attention that flows through your other contacts. Squaring the total penalizes both direct dependence and closure, and summing over contacts gives one number per vertex.",
        invariants: [
            "Each row p(i, ·) is a probability distribution over i's contacts.",
            "Every c(i, j) is a square, so it is nonnegative.",
            "Constraint is 0 exactly for isolated vertices under this convention.",
        ],
        correctness:
            "The definition of constraint is the sum over contacts of squared direct plus indirect investment. The loop computes exactly that sum: direct is p(i, j), indirect is the two-step term Σ_q p(i, q)p(q, j), and the running total accumulates every squared contribution. No approximation enters, so the reported values are exact up to floating-point rounding.",
        complexityRationale:
            "For each vertex the algorithm scans its contacts and, for each contact, scans the contacts again, so the work is bounded by O(V · Δ^2). The adjacency sets and the p rows together use O(V + E) space.",
        uses: [
            "Identifying structural holes and brokerage opportunities",
            "Measuring social capital in organizational networks",
            "Studying closure versus diversity in collaboration networks",
            "Comparing ego-network redundancy across vertices",
        ],
        references: [
            "Burt, Structural Holes: The Social Structure of Competition (1992)",
            "Burt, The network structure of social capital (2000)",
            "Freeman, The development of social network analysis (2004)",
        ],
        workedExample:
            "In a star with one center and d leaves, the center has p = 1/d toward each leaf and no indirect paths, so its constraint is d · (1/d)^2 = 1/d. Each leaf has a single contact and constraint 1. In a triangle, each vertex sees its two contacts also tied to each other, so the indirect term raises the constraint well above the star value.",
    },
    id: "burt-constraint",
    name: "Burt's Constraint",
    category: "graph",
    complexity: { time: "O(V · Δ^2)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "C", "D"],
            C: ["A", "B"],
            D: ["B", "E", "F"],
            E: ["D", "F"],
            F: ["D", "E"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the undirected graph and its degrees",
        "for each vertex i, set p(i,j) = 1 / degree(i) for each neighbor j",
        "for each neighbor j of i",
        "indirect ← Σ over other neighbors q of p(i,q) · p(q,j)",
        "c(i,j) ← (p(i,j) + indirect)^2",
        "constraint(i) ← Σ over neighbors j of c(i,j)",
        "done: report every constraint and their average",
    ],
};

export default module;
