/**
 * ihara-zeta-function.ts – Ihara Zeta Function by Prime Cycles
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Ihara zeta function packages the prime cycles of a graph the way the
 * Riemann zeta packages prime numbers:
 *
 *     ζ(u) = ∏ over prime cycles P of (1 − u^|P|)^(−1).
 *
 * A prime cycle is a closed walk with no immediate backtracking that is not a
 * power of a shorter closed walk, taken up to rotation. This module enumerates
 * non-backtracking walks up to a length bound, canonicalizes each closed one by
 * rotation, keeps the primitive ones, and multiplies the truncated Euler
 * product. Ihara's theorem connects the same series to the graph's adjacency
 * and degree matrices through the Bass determinant formula.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(A · (Δ − 1)^L) for A arcs, maximum degree Δ, and length bound L
 *   Space: O(A + P) for the arc adjacency and the prime cycles found
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The arcs of the walk being extended are BLUE (active).
 *   - A closed non-backtracking walk turns ORANGE (visited).
 *   - A newly discovered prime cycle is GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every closed non-backtracking walk factors uniquely into prime cycles.
 *   - A triangle contributes two prime cycles, one per orientation.
 *   - Trees have no prime cycles, so their Ihara zeta is 1.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;
type Meta = Record<string, number | string | boolean | Array<number | string>>;

interface ZetaInput {
    graph?: Adjacency;
    maxLength?: number;
}

const DEFAULT_GRAPH: Adjacency = {
    A: ["B", "C", "D"],
    B: ["A", "C", "D"],
    C: ["A", "B", "D"],
    D: ["A", "B", "C"],
};

const MAX_VISITS = 200_000;

function normalize(source: Adjacency): Adjacency {
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            if (v === u) continue;
            const sv = sets.get(v);
            if (!sv) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Adjacency = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function canonicalRotation(ids: string[]): string {
    let best = ids.join("|");
    for (let r = 1; r < ids.length; r += 1) {
        const rotated = [...ids.slice(r), ...ids.slice(0, r)].join("|");
        if (rotated < best) best = rotated;
    }
    return best;
}

function minimalPeriod(ids: string[]): number {
    const k = ids.length;
    for (let p = 1; p <= Math.floor(k / 2); p += 1) {
        if (k % p !== 0) continue;
        let ok = true;
        for (let i = p; i < k; i += 1) {
            if (ids[i] !== ids[i - p]) {
                ok = false;
                break;
            }
        }
        if (ok) return p;
    }
    return k;
}

function binomial(n: number, r: number): number {
    if (r < 0 || r > n) return 0;
    let result = 1;
    for (let i = 0; i < r; i += 1) result = (result * (n - i)) / (i + 1);
    return Math.round(result);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ZetaInput | null) ?? {};
    const adjacency = normalize(task.graph ?? DEFAULT_GRAPH);
    const maxLength = Math.max(3, Math.min(8, Math.floor(Number(task.maxLength ?? 6)) || 6));
    const labels = Object.keys(adjacency);
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);

    const arcs: Array<{ from: string; to: string; id: string }> = [];
    for (const u of labels) {
        for (const v of adjacency[u] ?? []) {
            if (u < v) {
                arcs.push({ from: u, to: v, id: `${u}->${v}` });
                arcs.push({ from: v, to: u, id: `${v}->${u}` });
            }
        }
    }
    arcs.sort((a, b) => a.id.localeCompare(b.id));
    const nextArcs: number[][] = arcs.map((arc) =>
        arcs
            .map((candidate, index) => ({ candidate, index }))
            .filter(({ candidate }) => candidate.from === arc.to && candidate.to !== arc.from)
            .map(({ index }) => index),
    );

    const primeSet = new Set<string>();
    const primeCounts = new Array<number>(maxLength + 1).fill(0);
    const closedWalks = new Array<number>(maxLength + 1).fill(0);
    const firstClosed = new Set<number>();
    const extensionShown = new Set<number>();
    let rotationShown = false;

    let step = 0;
    const snap = (
        description: string,
        line: number,
        extra: Meta = {},
        highlight: string[] = [],
        prime = false,
    ): VisualFrame => {
        const entities = nodes.map((node) => ({ ...node, state: "unvisited" as EntityState }));
        const highlightSet = new Set(highlight);
        const edges: VisualEdge[] = [];
        for (const u of labels) {
            for (const v of adjacency[u] ?? []) {
                if (u >= v) continue;
                const forward = `${u}->${v}`;
                const backward = `${v}->${u}`;
                let state: EntityState = "idle";
                if (highlightSet.has(forward) || highlightSet.has(backward)) {
                    state = prime ? "path" : "active";
                }
                edges.push({
                    id: `edge-${u}-${v}`,
                    sourceId: `node-${u}`,
                    targetId: `node-${v}`,
                    label: "",
                    state,
                    directed: false,
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                primeCounts: [...primeCounts],
                closedWalks: [...closedWalks],
                primeCycles: [...primeSet].sort(),
                ...extra,
            },
        };
    };

    yield snap("Build both orientations of every edge as directed arcs.", 0);

    const path: number[] = [];
    let visits = 0;
    let capped = false;
    function* walk(
        start: number,
        current: number,
        depth: number,
    ): Generator<VisualFrame, void, unknown> {
        visits += 1;
        if (visits > MAX_VISITS) {
            capped = true;
            return;
        }
        const arc = arcs[current] as { from: string; to: string; id: string };
        const first = arcs[start] as { from: string; to: string; id: string };
        if (depth >= 3 && arc.to === first.from && arc.from !== first.to) {
            const ids = path.map((index) => (arcs[index] as { id: string }).id);
            closedWalks[depth] = (closedWalks[depth] ?? 0) + 1;
            if (!firstClosed.has(depth)) {
                firstClosed.add(depth);
                yield snap(
                    `Closed non-backtracking walk of length ${depth}: ${ids.join(" ")}.`,
                    2,
                    { length: depth },
                    ids,
                );
            }
            const canonical = canonicalRotation(ids);
            if (!rotationShown && canonical !== ids.join("|")) {
                rotationShown = true;
                yield snap(
                    `Rotate to the lexicographically smallest form: ${canonical}.`,
                    3,
                    {
                        length: depth,
                    },
                    ids,
                );
            }
            if (minimalPeriod(ids) === depth && !primeSet.has(canonical)) {
                primeSet.add(canonical);
                primeCounts[depth] = (primeCounts[depth] ?? 0) + 1;
                yield snap(
                    `New prime cycle of length ${depth}: ${canonical}.`,
                    4,
                    { length: depth, primes: primeSet.size },
                    ids,
                    true,
                );
            }
        }
        if (depth >= maxLength) return;
        for (const next of nextArcs[current] ?? []) {
            if (!extensionShown.has(depth + 1)) {
                extensionShown.add(depth + 1);
                const preview = [...path, next].map((index) => (arcs[index] as { id: string }).id);
                yield snap(
                    `Extend to depth ${depth + 1} without immediately reversing the last arc.`,
                    1,
                    { depth: depth + 1 },
                    preview,
                );
            }
            path.push(next);
            yield* walk(start, next, depth + 1);
            path.pop();
            if (capped) return;
        }
    }

    for (let start = 0; start < arcs.length; start += 1) {
        path.push(start);
        yield* walk(start, start, 1);
        path.pop();
        if (capped) break;
    }

    if (capped) {
        yield snap(
            `Walk enumeration exceeded ${MAX_VISITS} prefixes; prime cycles and coefficients are undecided.`,
            5,
            { coefficients: "undecided", primeCounts: "undecided", capped: true },
        );
        return;
    }

    const coefficients = new Array<number>(maxLength + 1).fill(0);
    coefficients[0] = 1;
    for (let k = 3; k <= maxLength; k += 1) {
        const p = primeCounts[k] ?? 0;
        if (p === 0) continue;
        const factor = new Array<number>(maxLength + 1).fill(0);
        for (let j = 0; j * k <= maxLength; j += 1) factor[j * k] = binomial(p + j - 1, j);
        const product = new Array<number>(maxLength + 1).fill(0);
        for (let i = 0; i <= maxLength; i += 1) {
            for (let j = 0; i + j <= maxLength; j += 1) {
                product[i + j] += (coefficients[i] as number) * (factor[j] as number);
            }
        }
        for (let i = 0; i <= maxLength; i += 1) coefficients[i] = product[i] as number;
    }

    const terms = coefficients
        .slice(1)
        .map((coefficient, index) => (coefficient !== 0 ? `${coefficient}u^${index + 1}` : ""))
        .filter((term) => term.length > 0);
    yield snap(
        `Truncated Euler product: ζ(u) = ${terms.length > 0 ? `1 + ${terms.join(" + ")} + …` : "1"}.`,
        5,
        { coefficients },
    );

    yield snap(
        `Done: ${primeSet.size} prime cycle(s) up to length ${maxLength}; ${closedWalks.reduce((s, c) => s + c, 0)} closed walk(s).`,
        6,
        { coefficients, primes: primeSet.size },
    );
}

const module: AlgorithmModule = {
    id: "ihara-zeta-function",
    name: "Ihara Zeta Function",
    category: "graph",
    complexity: { time: "O(A · (Δ − 1)^L)", space: "O(A + P)" },
    defaultInput: { graph: DEFAULT_GRAPH, maxLength: 6 },
    visualType: "graph",
    run,
    pseudocode: [
        "build both orientations of every edge as arcs",
        "extend a walk only to an arc that does not immediately backtrack",
        "when the walk returns to its start, record the closed walk",
        "rotate the arc sequence to its lexicographically smallest form",
        "if the walk has no shorter period, it is a prime cycle; count it",
        "the Ihara zeta is the Euler product over prime cycles",
        "done: report prime counts and the first zeta coefficients",
    ],
    education: {
        intuition:
            "Closed walks in a graph behave like integers: every one is a power of a primitive cycle, and each primitive cycle can be rotated to start anywhere. The Ihara zeta is the Euler product that records those primitive cycles, exactly as the Riemann zeta records primes. Enumerating non-backtracking walks and canonicalizing them recovers the first few factors directly.",
        invariants: [
            "Every closed non-backtracking walk has a unique primitive root and a unique canonical rotation.",
            "A walk is prime exactly when its minimal period equals its length.",
            "The Euler product expands as a sum over multisets of prime cycles.",
        ],
        correctness:
            "A closed non-backtracking walk of length k satisfies k = p · r where r is its minimal period. Rotating to the smallest representation identifies all k rotations of the same cycle, and the period test keeps exactly the r = k walks. Each prime cycle is therefore inserted once, and the truncated product of (1 − u^k)^(−p_k) matches the Euler product up to degree L because the expansion of each geometric factor counts repetitions with the correct multiplicity.",
        complexityRationale:
            "There are 2E arcs, and each arc has at most Δ − 1 non-backtracking successors. Truncating at depth L visits O(A · (Δ − 1)^L) walk prefixes. Storing the arc adjacency and the distinct prime cycles uses O(A + P) space.",
        uses: [
            "Analyzing closed walks and spectra in expander graphs",
            "Quantum chaos and the Selberg trace formula for graphs",
            "Measuring network complexity through cycle structure",
        ],
        references: [
            "Ihara, On discrete subgroups of the two by two projective linear group over p-adic fields (1966)",
            "Bass, The Ihara–Selberg zeta function of a tree lattice, International Journal of Mathematics 1992",
            "Terras, Zeta Functions of Graphs: A Stroll through the Garden (2010)",
        ],
        workedExample:
            "A triangle has six closed non-backtracking walks of length 3: three starting points times two directions. Canonic rotation collapses each direction's three rotations, leaving two prime cycles, so p3 = 2. A tree has no closed non-backtracking walks, so all p_k = 0 and ζ(u) = 1.",
    },
};

export default module;
