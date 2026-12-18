/**
 * markov-absorption-probability.ts – Absorption Probabilities
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An absorbing Markov chain has states that can never be left and transient
 * states that eventually fall into one of them. Split the transition matrix
 * into Q (transient to transient) and R (transient to absorbing). The matrix
 * N = (I - Q)^-1 is the expected number of visits to each transient state, and
 * B = N R holds the absorption probabilities. This module solves
 * (I - Q) x = R[:, t] for each absorbing state t by Gaussian elimination, so
 * every probability is exact up to floating-point rounding.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T^3 A) – one elimination per absorbing state
 *   Space: O(T^2 + T A) for the matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The transient state whose equation is being solved is ORANGE (comparing).
 *   - Absorbing states are GREEN (sorted).
 *   - Edges into absorbing states are BLUE (path).
 */
import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Transition = [string, string, number];

interface Input {
    states?: string[];
    transitions?: Transition[];
    absorbing?: string[];
}

const FALLBACK_STATES = ["A", "B", "C", "D", "E"];
const FALLBACK_TRANSITIONS: Transition[] = [
    ["A", "B", 1],
    ["B", "A", 0.5],
    ["B", "C", 0.5],
    ["C", "B", 0.25],
    ["C", "D", 0.5],
    ["C", "E", 0.25],
    ["D", "D", 1],
    ["E", "E", 1],
];
const FALLBACK_ABSORBING = ["D", "E"];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const rawTransitions =
        Array.isArray(task.transitions) && task.transitions.length > 0
            ? task.transitions
            : FALLBACK_TRANSITIONS;
    const transitions: Transition[] = [];
    for (const entry of rawTransitions) {
        if (!Array.isArray(entry) || typeof entry[0] !== "string" || typeof entry[1] !== "string")
            continue;
        const probability = Number(entry[2]);
        if (!Number.isFinite(probability) || probability < 0) continue;
        transitions.push([entry[0], entry[1], probability]);
    }
    const stateOrder =
        Array.isArray(task.states) && task.states.length > 0
            ? task.states.filter((s): s is string => typeof s === "string")
            : FALLBACK_STATES;
    const states = [...new Set([...stateOrder, ...transitions.flatMap(([a, b]) => [a, b])])];
    if (states.length === 0) states.push("A");

    const outgoing = new Map<string, Map<string, number>>(states.map((s) => [s, new Map()]));
    for (const [a, b, p] of transitions) {
        const row = outgoing.get(a) ?? new Map<string, number>();
        row.set(b, (row.get(b) ?? 0) + p);
        outgoing.set(a, row);
    }
    for (const [source, row] of outgoing) {
        const total = [...row.values()].reduce((sum, p) => sum + p, 0);
        if (total > 0) for (const [target, p] of row) row.set(target, p / total);
    }
    const declared = Array.isArray(task.absorbing)
        ? task.absorbing.filter((s) => typeof s === "string")
        : FALLBACK_ABSORBING;
    const absorbing = new Set<string>();
    for (const state of declared) {
        if (states.includes(state)) absorbing.add(state);
    }
    for (const state of states) {
        const row = outgoing.get(state) ?? new Map();
        const self = row.get(state) ?? 0;
        if (row.size === 0 || (row.size === 1 && self === 1)) absorbing.add(state);
    }
    const transient = states.filter((s) => !absorbing.has(s));
    const absorbList = states.filter((s) => absorbing.has(s));

    const simpleAdjacency: Record<string, string[]> = {};
    for (const state of states) simpleAdjacency[state] = [];
    const probabilityLabel = new Map<string, number>();
    for (const [a, row] of outgoing) {
        for (const [b, p] of row) {
            if (!simpleAdjacency[a]?.includes(b)) simpleAdjacency[a]?.push(b);
            probabilityLabel.set(`${a}|${b}`, p);
        }
    }
    const nodes = makeGraphNodes(states);
    const edges = makeGraphEdges(simpleAdjacency);
    for (const edge of edges) {
        const a = edge.sourceId.replace("node-", "");
        const b = edge.targetId.replace("node-", "");
        edge.label = (probabilityLabel.get(`${a}|${b}`) ?? 0).toFixed(2);
    }
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    let step = 0;
    let singular = false;
    const snap = (
        description: string,
        line: number,
        current: string | null,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        for (const node of nodes) {
            const label = node.id.replace("node-", "");
            if (label === current) node.state = "comparing";
            else if (absorbing.has(label)) node.state = "sorted";
            else node.state = "visited";
        }
        for (const edge of edges) {
            const target = edge.targetId.replace("node-", "");
            edge.state = absorbing.has(target) ? "path" : "idle";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Absorbing chain with transient states [${transient.join(", ")}] and absorbing states [${absorbList.join(", ")}].`,
        0,
        null,
        { transient: transient.join(","), absorbing: absorbList.join(",") },
    );

    if (transient.length === 0 || absorbList.length === 0) {
        yield snap(
            `Nothing to solve: the chain needs at least one transient and one absorbing state.`,
            5,
            null,
            { error: "degenerate" },
        );
        return;
    }

    const q: number[][] = transient.map((a) => transient.map((b) => outgoing.get(a)?.get(b) ?? 0));
    const r: number[][] = transient.map((a) => absorbList.map((t) => outgoing.get(a)?.get(t) ?? 0));
    const base: number[][] = q.map((row, i) =>
        row.map((value, j) => (i === j ? 1 - value : -value)),
    );
    yield snap(
        `Build I - Q (${transient.length}x${transient.length}) and R (${transient.length}x${absorbList.length}).`,
        1,
        null,
        { q, r, base },
    );

    function* eliminate(target: string, column: number): Generator<VisualFrame, number[], unknown> {
        const m = transient.length;
        const matrix = base.map((row, i) => [...row, r[i]?.[column] ?? 0]);
        yield snap(
            `Solve (I - Q) x = R[:, ${target}], the column for absorbing state ${target}.`,
            2,
            target,
            { target, matrix: matrix.map((row) => [...row]) },
        );
        for (let col = 0; col < m; col += 1) {
            let pivot = col;
            for (let row = col + 1; row < m; row += 1) {
                if (Math.abs(matrix[row]?.[col] ?? 0) > Math.abs(matrix[pivot]?.[col] ?? 0) + 1e-12)
                    pivot = row;
            }
            if (pivot !== col) {
                const swap = matrix[col] as number[];
                matrix[col] = matrix[pivot] as number[];
                matrix[pivot] = swap;
            }
            const pivotValue = matrix[col]?.[col] ?? 0;
            if (Math.abs(pivotValue) < 1e-12) singular = true;
            for (let row = col + 1; row < m; row += 1) {
                const factor =
                    (matrix[row]?.[col] ?? 0) / (Math.abs(pivotValue) < 1e-12 ? 1 : pivotValue);
                if (Math.abs(factor) < 1e-15) continue;
                for (let k = col; k <= m; k += 1) {
                    matrix[row]![k] = (matrix[row]?.[k] ?? 0) - factor * (matrix[col]?.[k] ?? 0);
                }
                yield snap(
                    `Pivot on ${transient[col]} = ${pivotValue.toFixed(4)}; eliminate ${transient[row]} with factor ${factor.toFixed(4)}.`,
                    3,
                    target,
                    {
                        target,
                        pivot: col,
                        eliminating: row,
                        matrix: matrix.map((rowValues) => [...rowValues]),
                    },
                );
            }
        }
        const solution = new Array<number>(m).fill(0);
        for (let i = m - 1; i >= 0; i -= 1) {
            let sum = matrix[i]?.[m] ?? 0;
            for (let j = i + 1; j < m; j += 1) sum -= (matrix[i]?.[j] ?? 0) * (solution[j] ?? 0);
            const diagonal = matrix[i]?.[i] ?? 0;
            solution[i] = Math.abs(diagonal) < 1e-12 ? 0 : sum / diagonal;
        }
        yield snap(
            `Back-substitute for ${target}: ${transient.map((s, i) => `${s}=${(solution[i] ?? 0).toFixed(4)}`).join(", ")}.`,
            4,
            target,
            { target, solution: [...solution] },
        );
        return solution;
    }

    const probabilities: number[][] = transient.map(() =>
        new Array<number>(absorbList.length).fill(0),
    );
    for (let t = 0; t < absorbList.length; t += 1) {
        const target = absorbList[t] as string;
        const solution = yield* eliminate(target, t);
        for (let i = 0; i < transient.length; i += 1) {
            probabilities[i]![t] = solution[i] ?? 0;
        }
    }

    const distribution = transient.map(
        (state, i) =>
            `${state}: ${absorbList.map((t, j) => `${t}=${(probabilities[i]?.[j] ?? 0).toFixed(3)}`).join(", ")}`,
    );
    for (const node of nodes) node.state = "sorted";
    yield snap(
        singular
            ? `I - Q is singular: some transient state cannot reach an absorbing state, so these values are not absorption probabilities (${distribution.join("; ")}).`
            : `Done: ${distribution.join("; ")}.`,
        5,
        null,
        { probabilities, distribution, singular },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Once a chain can get stuck in absorbing states, the interesting question is where it gets stuck. For each starting state, absorption probabilities describe the chance of ending in each trap. Solving one linear system per trap is the exact way to answer it: the transient part of the chain leaks into each absorbing state, and the inverse of I minus Q measures how much of that leak reaches every target.",
        invariants: [
            "Every row of the transient block sums to one, so absorption is certain when all reachable closed classes are absorbing.",
            "The matrix I - Q is nonsingular exactly when every transient state can reach an absorbing state.",
            "Each computed absorption vector is a probability vector for its starting state.",
        ],
        correctness:
            "Conditioning on the first step gives x = Q x + r, where r is the column of R for the target. Rearranging yields (I - Q) x = r, which Gaussian elimination solves exactly up to rounding. Since this holds for every target, the computed rows are the absorption probabilities from every transient state.",
        complexityRationale:
            "Eliminating one T by T system costs O(T^3), and there are A absorbing targets, for O(T^3 A) time. The matrices Q, R, I - Q, and the augmented system use O(T^2 + T A) space.",
        uses: [
            "Gambler's ruin and random walks with absorbing boundaries",
            "Reliability and failure analysis of state machines",
            "Expected outcomes in Markov decision processes",
        ],
        references: [
            "Kemeny and Snell, Finite Markov Chains, 1960",
            "Grinstead and Snell, Introduction to Probability, absorbing Markov chains",
        ],
        workedExample:
            "With A -> B, B -> A or C, C -> B, D, or E, and D, E absorbing, the transient block is A, B, C. Solving for target D gives the probability of ending in D from each transient state, and repeating for E fills the two columns of the absorption matrix.",
    },
    id: "markov-absorption-probability",
    name: "Absorption Probabilities (Markov Chain)",
    category: "graph",
    complexity: { time: "O(T^3 A)", space: "O(T^2 + T A)" },
    defaultInput: {
        states: FALLBACK_STATES,
        transitions: FALLBACK_TRANSITIONS,
        absorbing: FALLBACK_ABSORBING,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the chain, transient states, and absorbing states",
        "build Q (transient to transient) and R (transient to absorbing)",
        "for each absorbing state t, set up (I - Q) x = R[:, t]",
        "eliminate below each pivot",
        "back-substitute to read the absorption probabilities",
        "done: report each transient state's absorption distribution",
    ],
};

export default module;
