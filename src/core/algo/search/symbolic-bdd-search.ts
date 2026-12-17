/**
 * symbolic-bdd-search.ts – Symbolic BDD Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Symbolic search explores a transition system without enumerating states one
 * by one. A set of states is a boolean function encoded as a reduced ordered
 * binary decision diagram (BDD), and the transition relation is another BDD
 * over current and next state bits. One step is an image computation:
 * intersect the current set with the relation, existentially quantify the
 * current bits, and rename the next bits back. Iterating to a fixed point
 * yields the reachable set, and BDD canonicity makes equality a pointer test.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · |BDD|) – dependent on the diagram size, not states
 *   Space: O(|BDD|) – unique table plus operation caches
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Reachable states are GREEN (sorted).
 *   - The newly computed frontier is PINK (highlight).
 *   - Unreachable states stay gray (unvisited); transitions are BLUE.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Canonical BDDs make set equality a single node-id comparison.
 *   - The image operator handles whole sets at once, so the iteration count
 *     is bounded by the diameter of the reachable subgraph.
 *   - BDD size can blow up for bad variable orders, which is the main risk.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface BddNode {
    variable: number;
    low: number;
    high: number;
}

/** A minimal reduced ordered BDD with memoized apply and quantification. */
class Bdd {
    private nodes: BddNode[] = [
        { variable: -1, low: -1, high: -1 },
        { variable: -1, low: -1, high: -1 },
    ];
    private unique = new Map<string, number>();
    private applyMemo = new Map<string, number>();
    private restrictMemo = new Map<string, number>();

    mk(variable: number, low: number, high: number): number {
        if (low === high) return low;
        const key = `${variable}:${low}:${high}`;
        const cached = this.unique.get(key);
        if (cached !== undefined) return cached;
        const id = this.nodes.length;
        this.nodes.push({ variable, low, high });
        this.unique.set(key, id);
        return id;
    }

    private variableOf(id: number): number {
        return id <= 1 ? Infinity : (this.nodes[id] as BddNode).variable;
    }

    private child(id: number, variable: number, branch: 0 | 1): number {
        if (id <= 1) return id;
        const node = this.nodes[id] as BddNode;
        if (node.variable !== variable) return id;
        return branch === 0 ? node.low : node.high;
    }

    apply(op: "and" | "or" | "xor", u: number, v: number): number {
        if (u <= 1 && v <= 1) {
            const a = u === 1;
            const b = v === 1;
            const result = op === "and" ? a && b : op === "or" ? a || b : a !== b;
            return result ? 1 : 0;
        }
        const key = `${op}:${u}:${v}`;
        const cached = this.applyMemo.get(key);
        if (cached !== undefined) return cached;
        const top = Math.min(this.variableOf(u), this.variableOf(v));
        const u0 = this.child(u, top, 0);
        const u1 = this.child(u, top, 1);
        const v0 = this.child(v, top, 0);
        const v1 = this.child(v, top, 1);
        const low = this.apply(op, u0, v0);
        const high = this.apply(op, u1, v1);
        const result = this.mk(top, low, high);
        this.applyMemo.set(key, result);
        return result;
    }

    and(u: number, v: number): number {
        return this.apply("and", u, v);
    }

    or(u: number, v: number): number {
        return this.apply("or", u, v);
    }

    not(u: number): number {
        return this.apply("xor", u, 1);
    }

    restrict(u: number, variable: number, value: 0 | 1): number {
        if (u <= 1) return u;
        const node = this.nodes[u] as BddNode;
        if (node.variable > variable) return u;
        const key = `${u}:${variable}:${value}`;
        const cached = this.restrictMemo.get(key);
        if (cached !== undefined) return cached;
        let result: number;
        if (node.variable === variable) {
            result = this.restrict(value === 0 ? node.low : node.high, variable, value);
        } else {
            result = this.mk(
                node.variable,
                this.restrict(node.low, variable, value),
                this.restrict(node.high, variable, value),
            );
        }
        this.restrictMemo.set(key, result);
        return result;
    }

    exists(u: number, variable: number): number {
        return this.or(this.restrict(u, variable, 0), this.restrict(u, variable, 1));
    }

    ite(condition: number, whenTrue: number, whenFalse: number): number {
        return this.or(this.and(condition, whenTrue), this.and(this.not(condition), whenFalse));
    }

    compose(u: number, variable: number, replacement: number): number {
        return this.ite(replacement, this.restrict(u, variable, 1), this.restrict(u, variable, 0));
    }

    evaluate(u: number, assignment: number[]): boolean {
        let current = u;
        while (current > 1) {
            const node = this.nodes[current] as BddNode;
            current = assignment[node.variable] === 1 ? node.high : node.low;
        }
        return current === 1;
    }

    nodeCount(): number {
        return this.nodes.length - 2;
    }
}

const BITS = 3;
const STATE_COUNT = 2 ** BITS;
const EDGES: [number, number][] = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 0],
    [1, 3],
    [2, 4],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { initial?: number } | null) ?? {};
    const initial =
        typeof task.initial === "number" && task.initial >= 0 && task.initial < STATE_COUNT
            ? Math.floor(task.initial)
            : 0;

    const bdd = new Bdd();
    let step = 0;
    const variable = (index: number): number => bdd.mk(index, 0, 1);

    const stateEq = (state: number, base: number): number => {
        let result = 1;
        for (let bit = 0; bit < BITS; bit += 1) {
            const literal =
                ((state >> bit) & 1) === 1 ? variable(base + bit) : bdd.not(variable(base + bit));
            result = bdd.and(result, literal);
        }
        return result;
    };

    const statesOf = (u: number): number[] => {
        const result: number[] = [];
        for (let state = 0; state < STATE_COUNT; state += 1) {
            const assignment = Array.from({ length: BITS }, (_, bit) => (state >> bit) & 1);
            if (bdd.evaluate(u, assignment)) result.push(state);
        }
        return result;
    };

    const emit = (
        reachable: number[],
        frontier: number[],
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = Array.from({ length: STATE_COUNT }, (_, state) => {
            let visual: EntityState = "unvisited";
            if (reachable.includes(state)) visual = "sorted";
            else if (frontier.includes(state)) visual = "highlight";
            return {
                id: `state-${state}`,
                type: "node" as const,
                label: String(state),
                value: state,
                state: visual,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { reachable: reachable.includes(state) },
            };
        });
        const edges = EDGES.map(([from, to]) => ({
            id: `edge-${from}-${to}`,
            sourceId: `state-${from}`,
            targetId: `state-${to}`,
            label: "",
            state: "visited" as EntityState,
            directed: true,
        }));
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                bddNodes: bdd.nodeCount(),
                frontier,
                reachable,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield emit([], [], `Encoding sets of ${STATE_COUNT} states as BDDs over ${BITS} bits.`, 0, {
        edges: EDGES.map(([from, to]) => `${from}->${to}`),
    });

    let current = stateEq(initial, 0);
    yield emit(statesOf(current), [], `Start with R = { ${initial} }.`, 1, { iteration: 0 });

    let relation = 0;
    for (const [from, to] of EDGES) {
        relation = bdd.or(relation, bdd.and(stateEq(from, 0), stateEq(to, BITS)));
    }
    yield emit(
        statesOf(current),
        [],
        `Build the transition relation T over current bits 0..${BITS - 1} and next bits ${BITS}..${2 * BITS - 1}.`,
        2,
        { edges: EDGES.length },
    );

    for (let iteration = 1; iteration <= STATE_COUNT; iteration += 1) {
        const before = statesOf(current);

        let image = bdd.and(current, relation);
        yield emit(before, [], `Iteration ${iteration}: intersect R with T.`, 3, { iteration });

        for (let bit = 0; bit < BITS; bit += 1) image = bdd.exists(image, bit);
        yield emit(
            before,
            statesOf(image),
            `Quantify away the current bits: the image over next bits has ${bdd.nodeCount()} BDD nodes.`,
            3,
            { iteration },
        );

        for (let bit = 0; bit < BITS; bit += 1)
            image = bdd.compose(image, BITS + bit, variable(bit));
        const frontier = statesOf(image);
        yield emit(
            before,
            frontier,
            `Rename next bits back to current bits: frontier { ${frontier.join(", ")} }.`,
            4,
            { iteration },
        );

        const next = bdd.or(current, image);
        const reachable = statesOf(next);
        yield emit(reachable, frontier, `R' = R ∪ image = { ${reachable.join(", ")} }.`, 5, {
            iteration,
        });

        const stable = next === current;
        yield emit(
            reachable,
            [],
            stable
                ? "R' equals R, so the fixed point is reached."
                : "R' differs from R, so iterate again.",
            6,
            { iteration, stable },
        );
        current = next;
        if (stable) break;
    }

    const reachable = statesOf(current);
    yield emit(
        reachable,
        [],
        `Done: the reachable states are { ${reachable.join(", ")} } using ${bdd.nodeCount()} BDD nodes.`,
        7,
        { reachable },
    );
}

const module: AlgorithmModule = {
    id: "symbolic-bdd-search",
    name: "Symbolic BDD Search",
    category: "searching",
    complexity: { time: "O(iterations · |BDD|)", space: "O(|BDD|)" },
    defaultInput: { initial: 0 },
    visualType: "graph",
    run,
    pseudocode: [
        "encode the state set as a BDD over three bits",
        "start with R = {initial state}",
        "build the transition relation T over current and next bits",
        "compute the image: ∃ current. (R ∧ T)",
        "rename next bits back to current bits",
        "R' = R ∪ image",
        "repeat until R' = R",
        "done: return the reachable states",
    ],
    education: {
        intuition:
            "Instead of popping one state at a time, symbolic search manipulates whole sets. Each set is a boolean function stored as a BDD, and a transition system is one big relation over pairs of states. Intersecting with the relation and hiding the current bits gives every successor of the set at once, and a fixed point gives everything reachable.",
        invariants: [
            "R always contains the initial state and only reachable states.",
            "The BDD for R is canonical, so two sets are equal exactly when their root ids are equal.",
            "The image of R under T is exactly the set of successors of states in R.",
        ],
        correctness:
            "The image computation implements the relational definition Post(R) = { t : ∃ s ∈ R, (s, t) ∈ T } by conjunction followed by existential quantification and variable renaming. Each iteration adds exactly the one-step successors, so by induction R after k rounds is the set reachable in at most k steps. The iteration stops only when no new states appear, which is the reachable set because the state space is finite.",
        complexityRationale:
            "Work per iteration is proportional to the size of the BDDs involved rather than the number of states, and the number of iterations is at most the diameter of the reachable subgraph. The unique table and the operation caches store one entry per distinct node and per memoized operation, so space is linear in the diagram size. A poor variable order can make the diagrams exponential, which is the known worst case.",
        uses: [
            "Hardware model checking and equivalence checking",
            "Symbolic planning over large state spaces",
            "Representing and querying large finite relations",
        ],
        references: [
            "Bryant, Graph-Based Algorithms for Boolean Function Manipulation, IEEE Transactions on Computers, 1986",
            "McMillan, Symbolic Model Checking, Kluwer Academic Publishers, 1993",
        ],
        workedExample:
            "With states 0 to 7 on three bits and edges 0→1, 1→2, 2→3, 3→4, 4→5, 5→0, 1→3, 2→4, starting from {0}, the first image is {1}, then {2,3}, then {4} on top of the old set, and so on until all of {0,1,2,3,4,5} is reached. States 6 and 7 never enter R.",
    },
};

export default module;
