/**
 * hydra-game.ts – The Kirby–Paris hydra battle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A hydra is a rooted tree whose leaves are heads. At step n Hercules chops
 * the rightmost head. If that head hangs directly from the root, it is simply
 * removed. Otherwise the hydra fights back: the chopped head's parent p is
 * copied n times and the copies replace p under p's parent. Despite this
 * explosive regrowth, every hydra is eventually defeated, a result that
 * cannot be proved in Peano arithmetic. The ordinal measure of a tree drops
 * at every step, which is why the battle must end.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * nodes) – one traversal and copy per step
 *   Space: O(nodes) for the tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The hydra is drawn as a tree, root at the top.
 *   - The rightmost head is YELLOW; its parent is PINK and grandparent BLUE.
 *   - Regrown copies appear in GREEN on the next frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The step budget keeps the visualization finite even though the tree grows.
 *   - Assigning the ordinal omega^(height) to each subtree makes the battle a
 *     strictly decreasing sequence of ordinals.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** A hydra is a list of child hydras; the top level is the root's children. */
type Hydra = Hydra[];

const DEFAULT_TREE: Hydra = [[[], []], [[]]];
const MAX_NODES = 200;
const MAX_TREE = 1000;

/** Deep copy of a hydra. */
function clone(hydra: Hydra): Hydra {
    return hydra.map(clone);
}

/** Count every node below the root. */
function countNodes(hydra: Hydra): number {
    return hydra.reduce((sum, child) => sum + 1 + countNodes(child), 0);
}

/** Path of child indices to the rightmost leaf, or null when the hydra is dead. */
function rightmostLeaf(hydra: Hydra, path: number[] = []): number[] | null {
    for (let i = hydra.length - 1; i >= 0; i -= 1) {
        const child = hydra[i] as Hydra;
        if (child.length === 0) return [...path, i];
        const deeper = rightmostLeaf(child, [...path, i]);
        if (deeper) return deeper;
    }
    return null;
}

/** The node reached by following a path of child indices. */
function nodeAt(hydra: Hydra, path: number[]): Hydra {
    let node = hydra;
    for (const index of path) node = node[index] as Hydra;
    return node;
}

/** Validate a nested-array input, rejecting anything too deep or too large. */
function parseTree(value: unknown, depth = 0): Hydra | null {
    if (!Array.isArray(value) || depth > 5) return null;
    const out: Hydra = [];
    for (const child of value) {
        const parsed = parseTree(child, depth + 1);
        if (parsed === null) return null;
        out.push(parsed);
    }
    return out;
}

interface FlatTree {
    entities: VisualEntity[];
    edges: VisualEdge[];
}

/** Flatten the hydra into node entities and parent edges with path-based ids. */
function flatten(hydra: Hydra, states: Map<string, EntityState>): FlatTree {
    const entities: VisualEntity[] = [
        {
            id: "node-root",
            type: "node",
            label: "root",
            value: 0,
            state: states.get("") ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { depth: 0, parentId: "", children: hydra.length },
        },
    ];
    const edges: VisualEdge[] = [];

    const visit = (children: Hydra, parentPath: string, parentId: string, depth: number): void => {
        children.forEach((child, index) => {
            const path = parentPath === "" ? `${index}` : `${parentPath}-${index}`;
            const id = `node-${path}`;
            entities.push({
                id,
                type: "node",
                label: child.length === 0 ? "head" : `${child.length}`,
                value: child.length,
                state: states.get(path) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { depth, parentId, children: child.length },
            });
            edges.push({
                id: `edge-${path}`,
                sourceId: parentId,
                targetId: id,
                label: "",
                state: states.get(path) ?? "idle",
                directed: true,
            });
            visit(child, path, id, depth + 1);
        });
    };

    visit(hydra, "", "node-root", 1);
    return { entities, edges };
}

/** Mark the head, its parent, and its grandparent for one frame. */
function pathStates(path: number[]): Map<string, EntityState> {
    const states = new Map<string, EntityState>();
    const key = (indices: number[]): string => indices.join("-");
    states.set(key(path), "comparing");
    if (path.length >= 2) states.set(key(path.slice(0, -1)), "highlight");
    if (path.length >= 3) states.set(key(path.slice(0, -2)), "active");
    return states;
}

/**
 * The hydra battle generator.
 *
 * @param input `{ tree, steps }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { tree?: unknown; steps?: number } | null) ?? {};
    const parsed = parseTree(task.tree);
    const tree: Hydra =
        parsed !== null && countNodes(parsed) <= MAX_NODES ? clone(parsed) : clone(DEFAULT_TREE);
    const budget = Math.max(1, Math.min(12, Math.trunc(Number(task.steps ?? 6))));

    let step = 0;
    let regrowth = 1;

    const frame = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const flat = flatten(tree, states);
        return {
            stepNumber: step++,
            entities: flat.entities,
            edges: flat.edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                step: regrowth - 1,
                regrowth,
                nodes: countNodes(tree),
                defeated: tree.length === 0,
                tree: JSON.stringify(tree),
                ...extra,
            },
        };
    };

    yield frame(new Map(), `Hercules faces a hydra with ${countNodes(tree)} head(s).`, 0);

    while (regrowth <= budget && tree.length > 0 && countNodes(tree) <= MAX_TREE) {
        const path = rightmostLeaf(tree);
        if (!path) break;
        yield frame(
            pathStates(path),
            `Step ${regrowth}: the rightmost head is at depth ${path.length}.`,
            4,
            {
                headDepth: path.length,
            },
        );

        const parentPath = path.slice(0, -1);
        const index = path[path.length - 1] as number;
        const parent = nodeAt(tree, parentPath);

        if (parentPath.length === 0) {
            parent.splice(index, 1);
            yield frame(new Map(), "The head hangs from the root, so it is removed for good.", 5, {
                branch: "root",
            });
        } else {
            yield frame(pathStates(path), "The head is not on the root, so the hydra regrows.", 1, {
                branch: "regrow",
            });

            const grandPath = parentPath.slice(0, -1);
            const parentIndex = parentPath[parentPath.length - 1] as number;
            yield frame(
                pathStates(path),
                `Parent p is at path [${parentPath}], grandparent g at [${grandPath}].`,
                1,
            );

            parent.splice(index, 1);
            yield frame(
                pathStates(parentPath),
                `Cut the head from p; p now has ${parent.length} child(ren).`,
                2,
                {
                    parentChildren: parent.length,
                },
            );

            const copies: Hydra[] = Array.from({ length: regrowth }, () => clone(parent));
            yield frame(
                pathStates(parentPath),
                `Make ${regrowth} copy(ies) of the remaining subtree at p.`,
                3,
                {
                    copies: regrowth,
                },
            );

            const grand = nodeAt(tree, grandPath);
            grand.splice(parentIndex, 1, ...copies);
            yield frame(
                new Map(),
                `Attach the copies to g in place of p; the hydra now has ${countNodes(tree)} head(s).`,
                6,
                {
                    nodes: countNodes(tree),
                },
            );
        }

        regrowth += 1;
        yield frame(
            new Map(),
            `Increment the step counter to ${regrowth}; heads remain: ${tree.length > 0}.`,
            7,
            {
                nextRegrowth: regrowth,
            },
        );
    }

    yield frame(
        new Map(),
        tree.length === 0
            ? `Done: the hydra is defeated after ${regrowth - 1} step(s).`
            : `Done for now: ${countNodes(tree)} head(s) remain after the step budget.`,
        8,
        { defeated: tree.length === 0 },
    );
}

/** The hydra game module, registered with the engine. */
const module: AlgorithmModule = {
    id: "hydra-game",
    name: "Hydra Game",
    category: "math",
    complexity: { time: "O(steps * nodes)", space: "O(nodes)" },
    defaultInput: { tree: DEFAULT_TREE, steps: 6 },
    visualType: "tree",
    run,
    pseudocode: [
        "build the hydra tree with the root at the top",
        "otherwise, let p be its parent and g the grandparent",
        "remove the head from p",
        "copy the remaining subtree at p n times",
        "at step n, find the rightmost head (a leaf)",
        "if its parent is the root, remove the head",
        "attach those copies to g in place of p",
        "increment n and continue while heads remain",
        "done: report the final tree and the number of steps",
    ],
    education: {
        intuition:
            "Cutting one head makes the hydra bigger, not smaller, so ordinary induction on the number of heads fails. The trick is to attach an ordinal to the tree: the base change from cutting corresponds to replacing omega^k * c with finitely many smaller terms. Ordinals cannot decrease forever, so the hydra must die.",
        invariants: [
            "Each step either removes a root-level head or replaces a parent subtree by finitely many copies of a strictly smaller subtree.",
            "The ordinal measure of the tree strictly decreases at every step.",
            "The tree is a finite rooted tree before and after each step.",
        ],
        correctness:
            "Assign to a node the ordinal omega raised to the ordinal of its subtree, and sum over siblings. Removing a head from p lowers p's ordinal, and replacing p by n copies changes omega^a to n * omega^b with b < a, which is still smaller. The root-level case simply removes a term. Since the ordinals below epsilon-zero are well ordered, no infinite decreasing sequence exists, so every battle ends. The implementation follows the same rule: find the rightmost head, cut it, and regrow n copies of its parent.",
        complexityRationale:
            "Each step traverses the tree to find the rightmost head and copies at most the parent subtree n times, so one step costs O(nodes). The step budget bounds the displayed work; the real number of steps is finite but grows astronomically with the initial tree.",
        uses: [
            "Independence results in mathematical logic",
            "Teaching ordinal descent and well-founded induction",
            "Illustrating fast-growing termination proofs",
        ],
        references: [
            "Kirby and Paris, Accessible Independence Results for Peano Arithmetic, Bulletin of the London Mathematical Society 14 (1982)",
            "Kirby, Hydra Games and the Peano Axioms, lecture notes",
        ],
        workedExample:
            "Start with root children A (two heads) and B (one head). Step 1 chops B's head and regrows one copy of B, step 2 chops a head of A and regrows two copies of A, and step 3 removes the root-level B. Later steps remove root-level copies one at a time, so the tree shrinks again.",
    },
};

export default module;
