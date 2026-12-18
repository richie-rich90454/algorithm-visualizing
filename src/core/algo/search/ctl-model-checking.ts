/**
 * ctl-model-checking.ts – CTL Model Checking
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * CTL model checking labels every state of a Kripke structure with the set of
 * subformulas it satisfies. Atomic propositions seed the labels, boolean
 * connectives combine them with set operations, and path quantifiers are
 * computed as fixed points over the predecessor operator. The formula is true
 * exactly at the states carrying its label.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|φ| · (|S| + |E|)) – one pass per subformula over the graph
 *   Space: O(|φ| · |S|) – a label set per subformula
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - States in the label being computed are GREEN (sorted).
 *   - States in the seed of a fixed point are PINK (highlight).
 *   - Edges are drawn BLUE (visited); unreached states stay gray.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - EX and AX are one-step predecessors; EF, AF, EG, and AG iterate them.
 *   - Least fixed points describe "eventually" and greatest ones "always".
 *   - The result is exact because the state space is finite.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Formula =
    | { kind: "atom"; name: string }
    | { kind: "not"; child: Formula }
    | { kind: "and" | "or" | "implies"; left: Formula; right: Formula }
    | { kind: "EX" | "AX" | "EF" | "AF" | "EG" | "AG"; child: Formula };

const STATES = [0, 1, 2, 3, 4];
const EDGES: [number, number][] = [
    [0, 1],
    [1, 2],
    [2, 1],
    [0, 3],
    [3, 4],
    [4, 4],
    [3, 0],
];
const PROPOSITIONS: Record<string, number[]> = { p: [0, 1], q: [4] };

function successors(state: number): number[] {
    return EDGES.filter(([from]) => from === state).map(([, to]) => to);
}

function parseFormula(text: string): Formula {
    const tokens = text.match(/->|[A-Za-z][A-Za-z0-9_]*|[!&|()]/g) ?? [];
    let index = 0;
    const peek = (): string | undefined => tokens[index];
    const eat = (expected?: string): string => {
        const token = tokens[index];
        if (token === undefined || (expected !== undefined && token !== expected)) {
            throw new Error(`unexpected token ${token ?? "end"}`);
        }
        index += 1;
        return token;
    };

    const parseAtom = (): Formula => {
        if (peek() === "(") {
            eat("(");
            const inner = parseImplies();
            eat(")");
            return inner;
        }
        const token = eat();
        if (["EX", "AX", "EF", "AF", "EG", "AG"].includes(token)) {
            return { kind: token as "EX" | "AX" | "EF" | "AF" | "EG" | "AG", child: parseUnary() };
        }
        return { kind: "atom", name: token };
    };
    const parseUnary = (): Formula => {
        if (peek() === "!") {
            eat("!");
            return { kind: "not", child: parseUnary() };
        }
        return parseAtom();
    };
    const parseAnd = (): Formula => {
        let node = parseUnary();
        while (peek() === "&") {
            eat("&");
            node = { kind: "and", left: node, right: parseUnary() };
        }
        return node;
    };
    const parseOr = (): Formula => {
        let node = parseAnd();
        while (peek() === "|") {
            eat("|");
            node = { kind: "or", left: node, right: parseAnd() };
        }
        return node;
    };
    const parseImplies = (): Formula => {
        const left = parseOr();
        if (peek() === "->") {
            eat("->");
            return { kind: "implies", left, right: parseImplies() };
        }
        return left;
    };

    const result = parseImplies();
    if (index !== tokens.length) throw new Error("trailing tokens");
    return result;
}

function formatFormula(formula: Formula): string {
    switch (formula.kind) {
        case "atom":
            return formula.name;
        case "not":
            return `¬${formatFormula(formula.child)}`;
        case "and":
            return `(${formatFormula(formula.left)} ∧ ${formatFormula(formula.right)})`;
        case "or":
            return `(${formatFormula(formula.left)} ∨ ${formatFormula(formula.right)})`;
        case "implies":
            return `(${formatFormula(formula.left)} → ${formatFormula(formula.right)})`;
        default:
            return `${formula.kind} ${formatFormula(formula.child)}`;
    }
}

function equalSets(a: Set<number>, b: Set<number>): boolean {
    return a.size === b.size && [...a].every((value) => b.has(value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { formula?: string } | null) ?? {};
    let formula: Formula;
    try {
        formula = parseFormula(
            typeof task.formula === "string" ? task.formula : "(AG (p -> AF q) & EG q) | EX p",
        );
    } catch {
        formula = parseFormula("(AG (p -> AF q) & EG q) | EX p");
    }

    let step = 0;
    const emit = (
        label: Set<number>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
        seed: Set<number> = new Set(),
    ): VisualFrame => {
        const entities: VisualEntity[] = STATES.map((state) => {
            let visual: EntityState = "idle";
            if (label.has(state)) visual = "sorted";
            else if (seed.has(state)) visual = "highlight";
            return {
                id: `state-${state}`,
                type: "node" as const,
                label: `s${state}`,
                value: state,
                state: visual,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    p: (PROPOSITIONS.p ?? []).includes(state),
                    q: (PROPOSITIONS.q ?? []).includes(state),
                },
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
            meta,
        };
        step += 1;
        return frame;
    };

    const all = new Set<number>(STATES);

    const preExists = (target: Set<number>): Set<number> => {
        const result = new Set<number>();
        for (const state of STATES) {
            if (successors(state).some((next) => target.has(next))) result.add(state);
        }
        return result;
    };
    const preForall = (target: Set<number>): Set<number> => {
        const result = new Set<number>();
        for (const state of STATES) {
            if (successors(state).every((next) => target.has(next))) result.add(state);
        }
        return result;
    };

    yield emit(
        new Set(),
        `Checking ${formatFormula(formula)} on ${STATES.length} states and ${EDGES.length} transitions.`,
        0,
        { formula: formatFormula(formula) },
    );

    for (const [name, states] of Object.entries(PROPOSITIONS)) {
        yield emit(
            new Set(states),
            `Atomic proposition ${name} holds at { ${states.join(", ")} }.`,
            1,
            { proposition: name },
        );
    }

    function* fixedPoint(
        seed: Set<number>,
        expand: (current: Set<number>) => Set<number>,
        name: string,
        codeLineNumber: number,
    ): Generator<VisualFrame, Set<number>, unknown> {
        let current = new Set(seed);
        for (let iteration = 0; iteration <= STATES.length; iteration += 1) {
            yield emit(
                current,
                `${name} iteration ${iteration}: Z = { ${[...current].sort((a, b) => a - b).join(", ")} }.`,
                codeLineNumber,
                { iteration, name, z: [...current].sort((a, b) => a - b) },
                seed,
            );
            const next = expand(current);
            if (equalSets(next, current)) return current;
            current = next;
        }
        return current;
    }

    function* label(node: Formula): Generator<VisualFrame, Set<number>, unknown> {
        yield emit(new Set(), `Labeling subformula ${formatFormula(node)}.`, 2, {
            subformula: formatFormula(node),
        });
        switch (node.kind) {
            case "atom":
                return new Set(PROPOSITIONS[node.name] ?? []);
            case "not": {
                const child = yield* label(node.child);
                return new Set([...all].filter((state) => !child.has(state)));
            }
            case "and": {
                const left = yield* label(node.left);
                const right = yield* label(node.right);
                return new Set([...left].filter((state) => right.has(state)));
            }
            case "or": {
                const left = yield* label(node.left);
                const right = yield* label(node.right);
                const result = new Set(left);
                for (const state of right) result.add(state);
                yield emit(
                    result,
                    `Union of ${formatFormula(node.left)} and ${formatFormula(node.right)}.`,
                    3,
                    {
                        subformula: formatFormula(node),
                    },
                );
                return result;
            }
            case "implies": {
                const left = yield* label(node.left);
                const right = yield* label(node.right);
                const result = new Set(
                    [...all].filter((state) => !left.has(state) || right.has(state)),
                );
                yield emit(
                    result,
                    `Implication: ¬left ∪ right gives { ${[...result].join(", ")} }.`,
                    3,
                    {
                        subformula: formatFormula(node),
                    },
                );
                return result;
            }
            case "EX": {
                const child = yield* label(node.child);
                const result = preExists(child);
                yield emit(
                    result,
                    `EX ${formatFormula(node.child)}: states with a successor in the child set.`,
                    4,
                    {
                        subformula: formatFormula(node),
                    },
                );
                return result;
            }
            case "AX": {
                const child = yield* label(node.child);
                const result = preForall(child);
                yield emit(
                    result,
                    `AX ${formatFormula(node.child)}: states whose successors all lie in the child set.`,
                    4,
                    {
                        subformula: formatFormula(node),
                    },
                );
                return result;
            }
            case "EF": {
                const child = yield* label(node.child);
                return yield* fixedPoint(
                    child,
                    (current) => {
                        const result = new Set(child);
                        for (const state of preExists(current)) result.add(state);
                        return result;
                    },
                    "EF (least fixed point)",
                    4,
                );
            }
            case "AF": {
                const child = yield* label(node.child);
                return yield* fixedPoint(
                    child,
                    (current) => {
                        const result = new Set(child);
                        for (const state of preForall(current)) result.add(state);
                        return result;
                    },
                    "AF (least fixed point)",
                    6,
                );
            }
            case "EG": {
                const child = yield* label(node.child);
                return yield* fixedPoint(
                    child,
                    (current) => {
                        const result = new Set(
                            [...child].filter((state) => preExists(current).has(state)),
                        );
                        return result;
                    },
                    "EG (greatest fixed point)",
                    5,
                );
            }
            case "AG": {
                const child = yield* label(node.child);
                return yield* fixedPoint(
                    child,
                    (current) => {
                        const result = new Set(
                            [...child].filter((state) => preForall(current).has(state)),
                        );
                        return result;
                    },
                    "AG (greatest fixed point)",
                    7,
                );
            }
        }
    }

    const satisfying = yield* label(formula);
    yield emit(
        satisfying,
        satisfying.size > 0
            ? `Done: ${formatFormula(formula)} holds at { ${[...satisfying].sort((a, b) => a - b).join(", ")} }.`
            : `Done: ${formatFormula(formula)} holds at no state.`,
        8,
        { formula: formatFormula(formula), label: [...satisfying].sort((a, b) => a - b) },
    );
}

const module: AlgorithmModule = {
    id: "ctl-model-checking",
    name: "CTL Model Checking",
    category: "searching",
    complexity: { time: "O(|φ| · (|S| + |E|))", space: "O(|φ| · |S|)" },
    defaultInput: { formula: "(AG (p -> AF q) & EG q) | EX p" },
    visualType: "graph",
    run,
    pseudocode: [
        "parse the formula into an AST over the Kripke structure",
        "label each state with the atomic propositions that hold there",
        "process each subformula bottom-up",
        "combine boolean connectives by set union, intersection, and complement",
        "EX φ: keep states with at least one successor in label(φ), and EF iterates this step",
        "EG φ: greatest fixed point Z = label(φ) ∩ pre∃(Z)",
        "AF φ: least fixed point Z = label(φ) ∪ pre∀(Z)",
        "AG φ: greatest fixed point Z = label(φ) ∩ pre∀(Z)",
        "done: return the states satisfying the formula",
    ],
    education: {
        intuition:
            "CTL asks questions about the tree of paths leaving each state. Instead of unfolding that tree, label each state with the subformulas it satisfies. One-step operators look at successors or all successors, and the long-run operators repeat that step until nothing changes: least fixed points capture 'eventually' and greatest fixed points capture 'always'.",
        invariants: [
            "A state carries a subformula's label exactly when the state satisfies it.",
            "Fixed-point iterations only add states for least fixed points and only remove states for greatest fixed points.",
            "pre∃(S) contains states with some successor in S; pre∀(S) contains states whose every successor is in S.",
        ],
        correctness:
            "Each case of the labeling function implements the CTL semantics for that operator. The fixed-point cases use the Kleene theorem for finite lattices: the monotone function reaches its least or greatest fixed point after at most |S| iterations. By induction on the formula structure every label is exact, so the root label is the satisfaction set.",
        complexityRationale:
            "Each subformula is labeled once. Boolean cases cost O(|S|), predecessor computations cost O(|S| + |E|), and each fixed point runs at most |S| iterations, so a subformula costs O(|S|·(|S| + |E|)) in the worst case, which is O(|φ|·(|S| + |E|)) per pass for the usual bound. Storing one label set per subformula costs O(|φ|·|S|).",
        uses: [
            "Hardware and protocol verification",
            "Checking safety and liveness properties of concurrent systems",
            "Teaching temporal logic and fixed-point computation",
        ],
        references: [
            "Clarke, Emerson, and Sistla, Automatic Verification of Finite-State Concurrent Systems Using Temporal Logic Specifications, ACM TOPLAS, 1986",
            "Huth and Ryan, Logic in Computer Science, Cambridge University Press, 2004",
        ],
        workedExample:
            "In the default structure, AF q is {4} because state 1 can loop forever through 1 and 2 without meeting q. Then p → AF q is {2,3,4}, and AG of that set shrinks to {4} because state 3 can move to 0, where the implication can fail. EG q is also {4}, so the conjunction is {4}. EX p adds {0,2,3}, giving the final set {0,2,3,4}.",
    },
};

export default module;
