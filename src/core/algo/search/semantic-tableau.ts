/**
 * semantic-tableau.ts – Semantic Tableau Proof Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A semantic tableau tests a propositional formula by breaking it into cases.
 * The root branch holds the formula. A conjunction is appended to the same
 * branch, while a disjunction splits the branch in two. A branch that contains
 * both P and ¬P is closed because it is contradictory. If every branch closes
 * the formula is unsatisfiable; if some branch reaches only literals, those
 * literals describe a satisfying assignment.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n) worst – a disjunction can double the number of branches
 *   Space: O(2^n) for the explored tree in the worst case
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The formula being expanded is YELLOW (active).
 *   - Closed branches are RED (error); open literals are GREEN (path).
 *   - Untouched nodes stay gray; expanded nodes turn PINK (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Sound and complete for propositional logic.
 *   - A closed branch is a local contradiction, so no global model can exist.
 *   - The first open literal branch is a witness of satisfiability.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Formula =
    | { kind: "var"; name: string }
    | { kind: "not"; child: Formula }
    | { kind: "and" | "or" | "implies"; left: Formula; right: Formula };

interface TreeNode {
    id: number;
    parent: number | null;
    formula: Formula;
    depth: number;
}

interface Leaf {
    nodeId: number;
    formulas: Formula[];
}

function parseFormula(text: string): Formula {
    const tokens = text.match(/->|[a-z][a-z0-9]*|[()!&|]/gi) ?? [];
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
        return { kind: "var", name: eat().toLowerCase() };
    };
    const parseNot = (): Formula => {
        if (peek() === "!") {
            eat("!");
            return { kind: "not", child: parseNot() };
        }
        return parseAtom();
    };
    const parseAnd = (): Formula => {
        let node = parseNot();
        while (peek() === "&") {
            eat("&");
            node = { kind: "and", left: node, right: parseNot() };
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
        case "var":
            return formula.name;
        case "not":
            return formula.child.kind === "var"
                ? `¬${formula.child.name}`
                : `¬(${formatFormula(formula.child)})`;
        case "and":
            return `(${formatFormula(formula.left)} ∧ ${formatFormula(formula.right)})`;
        case "or":
            return `(${formatFormula(formula.left)} ∨ ${formatFormula(formula.right)})`;
        case "implies":
            return `(${formatFormula(formula.left)} → ${formatFormula(formula.right)})`;
    }
}

function isLiteral(formula: Formula): boolean {
    return formula.kind === "var" || (formula.kind === "not" && formula.child.kind === "var");
}

function negate(formula: Formula): Formula {
    return { kind: "not", child: formula };
}

function expand(
    formula: Formula,
): { type: "alpha"; parts: Formula[] } | { type: "beta"; left: Formula; right: Formula } {
    if (formula.kind === "not") {
        const child = formula.child;
        if (child.kind === "not") return { type: "alpha", parts: [child.child] };
        if (child.kind === "and")
            return { type: "beta", left: negate(child.left), right: negate(child.right) };
        if (child.kind === "or")
            return { type: "alpha", parts: [negate(child.left), negate(child.right)] };
        if (child.kind === "implies")
            return { type: "alpha", parts: [child.left, negate(child.right)] };
    }
    if (formula.kind === "and") return { type: "alpha", parts: [formula.left, formula.right] };
    if (formula.kind === "or") return { type: "beta", left: formula.left, right: formula.right };
    if (formula.kind === "implies")
        return { type: "beta", left: negate(formula.left), right: formula.right };
    return { type: "alpha", parts: [] };
}

function isClosed(formulas: Formula[]): boolean {
    const positive = new Set<string>();
    const negative = new Set<string>();
    for (const formula of formulas) {
        if (formula.kind === "var") positive.add(formula.name);
        else if (formula.kind === "not" && formula.child.kind === "var")
            negative.add(formula.child.name);
    }
    return [...positive].some((name) => negative.has(name));
}

function makeNodes(nodes: TreeNode[], states: Map<number, EntityState>): VisualEntity[] {
    return nodes.map((node) => ({
        id: `node-${node.id}`,
        type: "node" as const,
        label: formatFormula(node.formula),
        value: node.id,
        state: states.get(node.id) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {
            parentId: node.parent === null ? "none" : `node-${node.parent}`,
            depth: node.depth,
        },
    }));
}

function modelOf(formulas: Formula[]): string {
    const values = new Map<string, string>();
    for (const formula of formulas) {
        if (formula.kind === "var") values.set(formula.name, "T");
        else if (formula.kind === "not" && formula.child.kind === "var")
            values.set(formula.child.name, "F");
    }
    return [...values.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, value]) => `${name}=${value}`)
        .join(",");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { formula?: string } | null) ?? {};
    let root: Formula;
    try {
        root = parseFormula(typeof task.formula === "string" ? task.formula : "(p | q) & (!p | r)");
    } catch {
        root = parseFormula("(p | q) & (!p | r)");
    }

    const nodes: TreeNode[] = [{ id: 0, parent: null, formula: root, depth: 0 }];
    const states = new Map<number, EntityState>();
    const leaves: Leaf[] = [{ nodeId: 0, formulas: [root] }];
    let step = 0;
    let expansions = 0;
    const maxNodes = 240;

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | null> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeNodes(nodes, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "tree",
            meta: { branches: leaves.length, expansions, nodes: nodes.length, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(`Tableau root: ${formatFormula(root)}.`, 0);

    let model: string | null = null;
    while (leaves.length > 0 && nodes.length < maxNodes) {
        yield emit(`Open branches remaining: ${leaves.length}; process one.`, 1);
        const leaf = leaves.shift() as Leaf;
        if (isClosed(leaf.formulas)) {
            states.set(leaf.nodeId, "error");
            continue;
        }
        const pending = leaf.formulas.find((formula) => !isLiteral(formula));
        if (pending === undefined) {
            model = modelOf(leaf.formulas);
            states.set(leaf.nodeId, "path");
            yield emit(
                `Every formula is a literal and no clash exists: model ${model || "empty"}.`,
                6,
                {
                    satisfiable: true,
                    model,
                },
            );
            break;
        }

        states.set(leaf.nodeId, "active");
        yield emit(`Pick non-literal ${formatFormula(pending)} on the branch.`, 2, {
            formula: formatFormula(pending),
        });
        const rule = expand(pending);
        expansions += 1;
        const base = leaf.formulas.filter((formula) => formula !== pending);
        let lastNode = leaf.nodeId;

        if (rule.type === "alpha") {
            states.set(leaf.nodeId, "visited");
            const branch = [...base];
            for (const part of rule.parts) {
                const id = nodes.length;
                nodes.push({
                    id,
                    parent: lastNode,
                    formula: part,
                    depth: nodes[lastNode]!.depth + 1,
                });
                lastNode = id;
                branch.push(part);
                states.set(id, "active");
                yield emit(`Conjunction: append ${formatFormula(part)} to the same branch.`, 3, {
                    formula: formatFormula(part),
                });
            }
            if (isClosed(branch)) {
                states.set(lastNode, "error");
                yield emit("The branch now contains a literal and its negation, so close it.", 5, {
                    closed: true,
                });
            } else {
                leaves.push({ nodeId: lastNode, formulas: branch });
            }
        } else {
            states.set(leaf.nodeId, "visited");
            const leftId = nodes.length;
            nodes.push({
                id: leftId,
                parent: leaf.nodeId,
                formula: rule.left,
                depth: nodes[leaf.nodeId]!.depth + 1,
            });
            const rightId = nodes.length;
            nodes.push({
                id: rightId,
                parent: leaf.nodeId,
                formula: rule.right,
                depth: nodes[leaf.nodeId]!.depth + 1,
            });
            yield emit(
                `Disjunction: split into ${formatFormula(rule.left)} and ${formatFormula(rule.right)}.`,
                4,
                {
                    left: formatFormula(rule.left),
                    right: formatFormula(rule.right),
                },
            );
            const leftBranch = [...base, rule.left];
            const rightBranch = [...base, rule.right];
            if (isClosed(leftBranch)) {
                states.set(leftId, "error");
            } else {
                leaves.push({ nodeId: leftId, formulas: leftBranch });
            }
            if (isClosed(rightBranch)) {
                states.set(rightId, "error");
            } else {
                leaves.push({ nodeId: rightId, formulas: rightBranch });
            }
            if (isClosed(leftBranch) || isClosed(rightBranch)) {
                yield emit(
                    "At least one new branch is contradictory and is closed immediately.",
                    5,
                    {
                        closed: true,
                    },
                );
            }
        }
    }

    const limitHit = model === null && leaves.length > 0 && nodes.length >= maxNodes;
    if (model !== null) {
        yield emit(`Search finished with the satisfying model ${model || "empty"}.`, 7, {
            satisfiable: true,
            model,
        });
    } else if (limitHit) {
        yield emit("Node limit reached before every branch was settled: result undetermined.", 7, {
            satisfiable: null,
            limitHit: true,
        });
    } else {
        yield emit("Every branch closed: the formula is unsatisfiable.", 7, { satisfiable: false });
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "To test a formula, try to build a satisfying assignment by case analysis. A conjunction forces both parts to hold, so put both on the same branch. A disjunction offers a choice, so split the branch in two. A branch that demands both P and ¬P is impossible; if every branch dies the formula is unsatisfiable, and any branch left with only literals gives an assignment.",
        invariants: [
            "The formula at the root is equisatisfiable with the disjunction of all open branches.",
            "A closed branch contains a literal and its negation and can never be extended to a model.",
            "Every open literal branch is a complete partial assignment.",
        ],
        correctness:
            "Each expansion rule is an equivalence: the conjunction of a branch's formulas is equivalent to the conjunction of the branches produced from it. Closing a contradictory branch removes only unsatisfiable branches, so the disjunction of the remaining branches stays equivalent to the root. If all branches close the root is unsatisfiable; if one reaches literals without a clash, assigning those literals satisfies every formula on it, and therefore the root.",
        complexityRationale:
            "Every disjunction can double the number of branches, and a formula with n connectives can produce up to 2^n branches, so the worst case is exponential in the formula size. Each branch stores its formulas and the tree stores every node, giving the same worst-case space.",
        uses: [
            "Decision procedures in description logics and modal logics",
            "Teaching the semantics of propositional connectives",
            "Front ends for automated theorem provers",
        ],
        references: [
            "Smullyan, First-Order Logic, Springer, 1968",
            "Fitting, Proof Methods for Modal and Intuitionistic Logics, Reidel, 1983",
            "D'Agostino, Gabbay, Hahnle, and Posegga, Handbook of Tableau Methods, Kluwer, 1999",
        ],
        workedExample:
            "For (p ∨ q) ∧ ¬r, the conjunction appends p ∨ q and ¬r. The disjunction then splits into a branch with p and one with q. Both carry ¬r, so both stay open, and either p or q together with r=false is a model.",
    },
    id: "semantic-tableau",
    name: "Semantic Tableau",
    category: "searching",
    complexity: { time: "O(2^n) worst", space: "O(2^n) worst" },
    defaultInput: { formula: "(p | q) & (!p | r)" },
    visualType: "tree",
    run,
    pseudocode: [
        "start the tableau with the formula as the root branch",
        "while some branch is open and unexpanded",
        "pick a non-literal formula F on that branch",
        "if F is a conjunction or double negation: append its parts",
        "if F is a disjunction or implication: split into two branches",
        "close a branch when it contains P and ¬P",
        "a fully literal open branch gives a satisfying assignment",
        "done: report the model, or unsatisfiable if every branch closed",
    ],
};

export default module;
