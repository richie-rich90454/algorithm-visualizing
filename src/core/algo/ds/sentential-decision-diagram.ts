/**
 * sentential-decision-diagram.ts – Sentential Decision Diagram (SDD)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An SDD is a canonical representation of a Boolean function, just like a
 * reduced ordered BDD, but it is built against a *vtree*: a binary tree whose
 * leaves are the variables. At an internal vtree node with left variables L and
 * right variables R, the function is written in *normal form*
 *
 *     f = (p1 AND s1) OR (p2 AND s2) OR ... OR (pk AND sk)
 *
 * where the primes pi are a partition of L (disjoint and covering every
 * assignment) and each sub si is a function over R. Grouping left assignments
 * that share the same cofactor, and recursing on both parts, produces the
 * unique compressed normal form for that vtree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the worst case for this direct construction, since a
 *          node enumerates the assignments of its left variables
 *   Space: O(size of the resulting diagram)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cells show the vtree split and the groups discovered at each node.
 *   - A group is displayed as "prime -> sub".
 *   - Collapsed elements are marked as highlights.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Canonical: equal functions get structurally equal SDDs for the same vtree.
 *   - More compact than BDDs for many structured functions (e.g. parity).
 *   - The vtree determines both the size and the shape of the diagram.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A truth table over n variables, indexed by the assignment read as a binary number. */
type Table = boolean[];

/** A binary vtree over variable indices. */
interface VTree {
    variables: number[];
    left?: VTree;
    right?: VTree;
}

/** An SDD node: a constant, a literal, or a decision node with compressed elements. */
export type Sdd =
    | { kind: "terminal"; value: boolean }
    | { kind: "literal"; variable: number; negated: boolean }
    | { kind: "decision"; elements: Array<{ prime: Sdd; sub: Sdd }> };

/** Build a balanced vtree over the given variable indices. */
function buildVTree(variables: number[]): VTree {
    if (variables.length <= 1) {
        return { variables };
    }
    const mid = Math.ceil(variables.length / 2);
    return {
        variables,
        left: buildVTree(variables.slice(0, mid)),
        right: buildVTree(variables.slice(mid)),
    };
}

/** Global table index for a local assignment of a subset of variables. */
function expandVars(local: number, vars: number[], n: number): number {
    let index = 0;
    for (let v = 0; v < n; v += 1) {
        const position = vars.indexOf(v);
        const bit = position < 0 ? 0 : (local >> (vars.length - 1 - position)) & 1;
        index = (index << 1) | bit;
    }
    return index;
}

/** Project a global assignment onto a subset of variables, as a local number. */
function projection(index: number, vars: number[], n: number): number {
    let local = 0;
    for (const v of vars) {
        local = (local << 1) | ((index >> (n - 1 - v)) & 1);
    }
    return local;
}

/** Restrict a table by fixing the left variables to one assignment. */
function restrictLeft(f: Table, leftVars: number[], leftBits: number, n: number): Table {
    const out: Table = new Array(1 << n).fill(false);
    for (let index = 0; index < 1 << n; index += 1) {
        let source = index;
        for (let i = 0; i < leftVars.length; i += 1) {
            const v = leftVars[i] as number;
            const bit = (leftBits >> (leftVars.length - 1 - i)) & 1;
            const position = n - 1 - v;
            source = bit ? source | (1 << position) : source & ~(1 << position);
        }
        out[index] = f[source] ?? false;
    }
    return out;
}

/** Characteristic table of a set of local assignments to a subset of variables. */
function charTable(vars: number[], masks: number[], n: number): Table {
    const allowed = new Set(masks);
    return Array.from({ length: 1 << n }, (_, index) => allowed.has(projection(index, vars, n)));
}

/** Lift a local cofactor pattern over a subset of variables to a full table. */
function subTable(pattern: boolean[], vars: number[], n: number): Table {
    return Array.from(
        { length: 1 << n },
        (_, index) => pattern[projection(index, vars, n)] ?? false,
    );
}

/** True, false, or null when the function is not constant on the given variables. */
function constantValue(f: Table, vars: number[], n: number): boolean | null {
    let first: boolean | undefined;
    for (let local = 0; local < 1 << vars.length; local += 1) {
        const value = f[expandVars(local, vars, n)] ?? false;
        if (first === undefined) {
            first = value;
        } else if (first !== value) {
            return null;
        }
    }
    return first ?? false;
}

/** Whether an SDD is the constant true. */
function isTrue(sdd: Sdd): boolean {
    return sdd.kind === "terminal" && sdd.value;
}

/** A compact readable form of an SDD. */
export function summarizeSdd(sdd: Sdd, labels: string[]): string {
    switch (sdd.kind) {
        case "terminal":
            return sdd.value ? "true" : "false";
        case "literal":
            return `${sdd.negated ? "not " : ""}${labels[sdd.variable] ?? `x${sdd.variable}`}`;
        case "decision":
            return sdd.elements
                .map(
                    (element) =>
                        `(${summarizeSdd(element.prime, labels)} & ${summarizeSdd(element.sub, labels)})`,
                )
                .join(" | ");
    }
}

/** Evaluate an SDD on one assignment (a bit per variable, variable 0 most significant). */
export function evaluateSdd(sdd: Sdd, assignment: number, n: number): boolean {
    switch (sdd.kind) {
        case "terminal":
            return sdd.value;
        case "literal": {
            const bit = (assignment >> (n - 1 - sdd.variable)) & 1;
            return sdd.negated ? bit === 0 : bit === 1;
        }
        case "decision": {
            const active = sdd.elements.find((element) =>
                evaluateSdd(element.prime, assignment, n),
            );
            return active ? evaluateSdd(active.sub, assignment, n) : false;
        }
    }
}

/** One row of cells, used by every frame. */
function cells(labels: string[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return labels.map((label, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label,
        value: label,
        state: states.get(index) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    }));
}

/** Shared frame builder so the recursion can emit steps in order. */
interface Context {
    frame: (
        description: string,
        codeLineNumber: number,
        labels: string[],
        states?: Map<number, EntityState>,
        meta?: Record<string, number | string | boolean>,
    ) => void;
    labels: string[];
    n: number;
}

/** Recursively build the canonical SDD for f over a vtree, emitting frames. */
function build(vtree: VTree, f: Table, context: Context): Sdd {
    const vars = vtree.variables;
    const n = context.n;
    const constant = constantValue(f, vars, n);
    if (constant !== null) {
        context.frame(
            `Over {${vars.join(", ")}} the function is constant ${constant} – a terminal node, so the normal form compresses to one value.`,
            2,
            [`vars: ${vars.join(",")}`, `constant: ${constant}`],
            new Map([[1, "highlight"]]),
            { elements: 0 },
        );
        return { kind: "terminal", value: constant };
    }

    if (!vtree.left || !vtree.right) {
        const x = vars[0] as number;
        const atZero = f[expandVars(0, vars, n)] ?? false;
        const atOne = f[expandVars(1, vars, n)] ?? false;
        const negated = atZero && !atOne;
        context.frame(
            `Leaf vtree for ${context.labels[x]}: the function is the literal ${negated ? "not " : ""}${context.labels[x]}.`,
            2,
            [`vars: ${vars.join(",")}`, `literal: ${negated ? "not " : ""}${context.labels[x]}`],
            new Map([[1, "sorted"]]),
            { elements: 1 },
        );
        return { kind: "literal", variable: x, negated };
    }

    const left = vtree.left;
    const right = vtree.right;
    context.frame(
        `Split {${vars.join(", ")}} into left {${left.variables.join(", ")}} and right {${right.variables.join(", ")}}.`,
        1,
        [`left: ${left.variables.join(",")}`, `right: ${right.variables.join(",")}`],
        new Map([[0, "comparing"]]),
        { elements: 0 },
    );

    // Group left assignments by their cofactor over the right variables.
    const groups = new Map<string, number[]>();
    for (let assignment = 0; assignment < 1 << left.variables.length; assignment += 1) {
        const cofactor = restrictLeft(f, left.variables, assignment, n);
        const pattern: boolean[] = [];
        for (let local = 0; local < 1 << right.variables.length; local += 1) {
            pattern.push(cofactor[expandVars(local, right.variables, n)] ?? false);
        }
        const key = pattern.map((value) => (value ? "1" : "0")).join("");
        groups.set(key, [...(groups.get(key) ?? []), assignment]);
        context.frame(
            `Left assignment ${assignment.toString(2).padStart(left.variables.length, "0")} gives cofactor ${key} over the right variables.`,
            2,
            [`assignment: ${assignment}`, `cofactor: ${key}`],
            new Map([[1, "comparing"]]),
            { groups: groups.size },
        );
    }

    for (const [key, masks] of groups) {
        context.frame(
            `Group ${key} collects left assignment(s) {${masks.join(", ")}} that share one cofactor.`,
            2,
            [`group: ${key}`, `assignments: ${masks.join(",")}`],
            new Map([[0, "active"]]),
            { groups: groups.size },
        );
    }

    const elements: Array<{ prime: Sdd; sub: Sdd }> = [];
    for (const [key, masks] of groups) {
        const pattern = [...key].map((bit) => bit === "1");
        if (!pattern.some(Boolean)) {
            context.frame(
                `Group ${key} has the all-false cofactor, so its element is dropped during compression.`,
                5,
                [`group: ${key}`, "dropped: false sub"],
                new Map([[1, "error"]]),
                { elements: elements.length },
            );
            continue;
        }
        context.frame(
            `Element for group ${key}: prime covers ${masks.length} left assignment(s), sub is ${key}.`,
            3,
            [`prime: ${masks.join(",")}`, `sub: ${key}`],
            new Map([
                [0, "active"],
                [1, "active"],
            ]),
            { elements: elements.length },
        );
        context.frame(
            `Recursing into the prime over the left vtree {${left.variables.join(", ")}}.`,
            4,
            [`build prime for ${key}`],
            new Map([[0, "highlight"]]),
            { elements: elements.length },
        );
        const prime = build(left, charTable(left.variables, masks, n), context);
        context.frame(
            `Prime ${summarizeSdd(prime, context.labels)} is attached to the element.`,
            5,
            [`prime: ${summarizeSdd(prime, context.labels)}`],
            new Map([[0, "active"]]),
            { elements: elements.length },
        );
        context.frame(
            `Recursing into the sub over the right vtree {${right.variables.join(", ")}}.`,
            4,
            [`build sub for ${key}`],
            new Map([[0, "highlight"]]),
            { elements: elements.length },
        );
        const sub = build(right, subTable(pattern, right.variables, n), context);
        elements.push({ prime, sub });
        context.frame(
            `Sub ${summarizeSdd(sub, context.labels)} is attached; the element for group ${key} is complete.`,
            5,
            [`sub: ${summarizeSdd(sub, context.labels)}`],
            new Map([[0, "active"]]),
            { elements: elements.length },
        );
    }

    if (elements.length === 1 && isTrue((elements[0] as { prime: Sdd }).prime)) {
        const only = elements[0] as { prime: Sdd; sub: Sdd };
        context.frame(
            "The single prime is true, so the element collapses to its sub.",
            5,
            ["prime: true", `result: ${summarizeSdd(only.sub, context.labels)}`],
            new Map([[1, "sorted"]]),
            { elements: 1 },
        );
        return only.sub;
    }

    context.frame(
        `Compressed normal form at this node has ${elements.length} element(s): ${elements.map((element) => `(${summarizeSdd(element.prime, context.labels)} & ${summarizeSdd(element.sub, context.labels)})`).join(" | ")}.`,
        5,
        elements.map(
            (element) =>
                `${summarizeSdd(element.prime, context.labels)} -> ${summarizeSdd(element.sub, context.labels)}`,
        ),
        new Map([[0, "sorted"]]),
        { elements: elements.length },
    );
    return { kind: "decision", elements };
}

/**
 * Compile a truth table into a canonical SDD and collect the teaching frames.
 *
 * @param labels Variable names.
 * @param truthTable The function, indexed by the assignment as a binary number.
 * @returns The SDD and the frames describing how it was built.
 */
export function compileSdd(
    labels: string[],
    truthTable: boolean[],
): { sdd: Sdd; frames: VisualFrame[] } {
    const n = Math.max(1, Math.min(4, labels.length));
    const table: Table = Array.from({ length: 1 << n }, (_, index) => truthTable[index] ?? false);
    const frames: VisualFrame[] = [];
    let step = 0;
    const context: Context = {
        labels,
        n,
        frame: (description, codeLineNumber, cellLabels, states, meta = {}) => {
            frames.push({
                stepNumber: step,
                entities: cells(cellLabels, states),
                edges: [],
                description,
                codeLineNumber,
                layout: "grid",
                meta,
            });
            step += 1;
        },
    };

    const vtree = buildVTree([...Array(n).keys()]);
    context.frame(
        `Building an SDD for ${labels.slice(0, n).join(", ")} with truth table [${table.map((value) => (value ? 1 : 0)).join("")}] over a balanced vtree.`,
        0,
        [
            `vars: ${labels.slice(0, n).join(",")}`,
            `table: ${table.map((value) => (value ? 1 : 0)).join("")}`,
        ],
        new Map(),
        { variables: n },
    );

    const sdd = build(vtree, table, context);

    context.frame(
        `Done: the canonical SDD is ${summarizeSdd(sdd, labels)}.`,
        6,
        [
            `result: ${summarizeSdd(sdd, labels)}`,
            `elements: ${sdd.kind === "decision" ? sdd.elements.length : 0}`,
        ],
        new Map([[0, "sorted"]]),
        { elements: sdd.kind === "decision" ? sdd.elements.length : 0 },
    );

    return { sdd, frames };
}

/**
 * The SDD generator.
 *
 * @param input `{ labels, truthTable }` – variable names and the function as a
 *        truth table indexed by the assignment read as a binary number.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { labels?: string[]; truthTable?: boolean[] } | null) ?? {};
    const labels = task.labels ?? ["x0", "x1", "x2"];
    const source = task.truthTable ?? [false, false, false, true, false, true, true, true];
    const { frames } = compileSdd(labels, source);
    for (const frame of frames) {
        yield frame;
    }
}

/** The SDD module, registered with the engine. */
const module: AlgorithmModule = {
    id: "sentential-decision-diagram",
    name: "Sentential Decision Diagram",
    category: "data-structures",
    complexity: { time: "O(2^n) per vtree node", space: "O(SDD size)" },
    defaultInput: {
        labels: ["x0", "x1", "x2"],
        truthTable: [false, false, false, true, false, true, true, true],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with a vtree over the variables and the target truth table",
        "split the node's variables into a left and right part",
        "for each left assignment compute the cofactor, then group identical ones",
        "each group becomes an element: prime covers the group, sub is the cofactor",
        "recursively build the prime over the left vtree and the sub over the right",
        "attach them: drop a false sub, collapse a true prime, record the element",
        "done: the canonical sentential decision diagram represents the function",
    ],
    education: {
        intuition:
            "An SDD generalizes a decision tree by allowing a node to branch on a whole block of variables at once. A vtree decides which block goes where, and each node stores a compressed OR of conjunctions: a prime over the left block paired with a sub over the right block. Sharing identical subs keeps the diagram small while the fixed vtree keeps it canonical.",
        invariants: [
            "The primes of one decision node are pairwise disjoint and cover every assignment of the left variables.",
            "Two elements of one node never have the same sub.",
            "Every node is the unique normal form for its function and vtree.",
        ],
        correctness:
            "For any assignment exactly one prime is true because the primes partition the left block, so the normal form evaluates to the sub of that prime, which is the cofactor of the function. Hence the diagram equals the function. Recursing on the primes and subs preserves this equality, and compression removes only elements that contribute nothing or are forced, so the result is still equal to the function. Because grouping and ordering are fixed by the vtree, equal functions produce structurally equal diagrams, which gives canonicity.",
        complexityRationale:
            "Each vtree node enumerates the assignments of its left block (2^|L| of them) and compares cofactors over the right block, so this direct construction is exponential in the worst case. The diagram itself can be far smaller than the truth table for structured functions, and the space used is proportional to the number of nodes plus the elements they store.",
        uses: [
            "Compiling knowledge bases and Bayesian network factors",
            "Exact probabilistic inference over structured distributions",
            "Configurators and reliability analysis where many functions share structure",
        ],
        references: [
            "A. Darwiche, SDD: A New Canonical Representation of Propositional Knowledge Bases, IJCAI 2011",
            "A. Darwiche and P. Marquis, A Knowledge Compilation Map, Journal of Artificial Intelligence Research 2002",
            "D. E. Knuth, The Art of Computer Programming, Vol. 4A, on decision diagrams",
        ],
        workedExample:
            "For majority(x0, x1, x2) with vtree ((x0 x1) x2), the root groups the left assignments by their cofactor over x2: 00 gives false, 01 and 10 both give x2, and 11 gives true. The first group is dropped, the middle group becomes (x0 XOR x1) with x2, and the last becomes (x0 AND x1) with true, so the root has two elements. The prime x0 XOR x1 is then compiled over (x0 x1) into two literal elements.",
    },
};

export default module;
