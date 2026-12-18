/**
 * karp-miller-coverability.ts – Karp-Miller Coverability Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Petri net has places holding tokens and transitions that move tokens
 * around. Karp-Miller decides whether some reachable marking dominates a
 * target by building a finite tree of markings. When a successor marking is
 * at least as large as one of its ancestors, the repeatable difference is
 * replaced by ω (unbounded), which collapses an infinite reachability set
 * into finitely many nodes. Coverability is then a comparison against the
 * target.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the number of places in the worst case
 *   Space: O(number of tree nodes · places)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The marking being expanded is YELLOW (active).
 *   - A newly attached marking is PINK (highlight).
 *   - A duplicate marking is RED (error) and is not attached.
 *   - Markings that cover the target are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Termination follows from the fact that markings form a well-quasi-order.
 *   - The tree over-approximates reachability but is exact for coverability.
 *   - ω means "this place can grow without bound along a repeatable cycle".
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Transition {
    name: string;
    input: number[];
    output: number[];
}

interface TreeNode {
    id: number;
    marking: number[];
    parent: number | null;
    transition: string | null;
}

const PLACES = ["a", "b", "c"];
const TRANSITIONS: Transition[] = [
    { name: "t1", input: [1, 0, 0], output: [0, 1, 0] },
    { name: "t2", input: [0, 1, 0], output: [1, 0, 0] },
    { name: "t3", input: [0, 1, 0], output: [0, 1, 1] },
];
const INITIAL = [1, 0, 0];

function formatMarking(marking: number[]): string {
    return `(${marking.map((value) => (value === Infinity ? "ω" : String(value))).join(",")})`;
}

function sameMarking(a: number[], b: number[]): boolean {
    return a.length === b.length && a.every((value, index) => value === b[index]);
}

function dominates(a: number[], b: number[]): boolean {
    return a.every((value, index) => value >= (b[index] ?? 0));
}

function enabled(marking: number[], transition: Transition): boolean {
    return transition.input.every((need, index) => (marking[index] ?? 0) >= need);
}

function fire(marking: number[], transition: Transition): number[] {
    return marking.map(
        (value, index) => value - (transition.input[index] ?? 0) + (transition.output[index] ?? 0),
    );
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { target?: number[] } | null) ?? {};
    const target =
        Array.isArray(task.target) && task.target.length === PLACES.length
            ? task.target.map((value) => Number(value))
            : [0, 0, 1];

    const tree: TreeNode[] = [{ id: 0, marking: [...INITIAL], parent: null, transition: null }];
    const queue: number[] = [0];
    let step = 0;

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const entities: VisualEntity[] = tree.map((node) => ({
            id: `node-${node.id}`,
            type: "node" as const,
            label: formatMarking(node.marking),
            value: node.id,
            state: states.get(node.id) ?? "visited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                parentId: node.parent === null ? "none" : `node-${node.parent}`,
                transition: node.transition ?? "root",
            },
        }));
        const edges = tree
            .filter((node): node is TreeNode & { parent: number } => node.parent !== null)
            .map((node) => ({
                id: `edge-${node.parent}-${node.id}`,
                sourceId: `node-${node.parent}`,
                targetId: `node-${node.id}`,
                label: node.transition ?? "",
                state: "visited" as EntityState,
                directed: true,
            }));
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    const covering = (): number[] =>
        tree.filter((node) => dominates(node.marking, target)).map((node) => node.id);

    yield emit(
        new Map([[0, "active"]]),
        `Initial marking ${formatMarking(INITIAL)}; target ${formatMarking(target)}.`,
        0,
        { nodes: tree.length, places: PLACES, target },
    );

    while (queue.length > 0) {
        const currentId = queue.shift() as number;
        const current = tree[currentId] as TreeNode;

        yield emit(
            new Map([[currentId, "active"]]),
            `Expanding ${formatMarking(current.marking)}.`,
            1,
            { nodes: tree.length, queue: queue.length },
        );

        for (const transition of TRANSITIONS) {
            if (!enabled(current.marking, transition)) continue;

            yield emit(
                new Map([[currentId, "active"]]),
                `Transition ${transition.name} is enabled at ${formatMarking(current.marking)}.`,
                2,
                { transition: transition.name },
            );

            let successor = fire(current.marking, transition);
            yield emit(
                new Map([[currentId, "active"]]),
                `${formatMarking(current.marking)} - in(${transition.name}) + out(${transition.name}) = ${formatMarking(successor)}.`,
                3,
                { successor: formatMarking(successor), transition: transition.name },
            );

            // Accelerate against every marking on the path from the root to
            // the current node, including the current node itself.
            const path: TreeNode[] = [];
            let cursor: TreeNode | null = current;
            while (cursor !== null) {
                path.push(cursor);
                cursor = cursor.parent === null ? null : (tree[cursor.parent] as TreeNode);
            }
            let accelerated = false;
            for (const ancestor of path) {
                if (
                    dominates(successor, ancestor.marking) &&
                    !sameMarking(successor, ancestor.marking)
                ) {
                    successor = successor.map((value, index) =>
                        value > (ancestor.marking[index] ?? 0) ? Infinity : value,
                    );
                    accelerated = true;
                }
            }
            if (accelerated) {
                yield emit(
                    new Map([[currentId, "active"]]),
                    `A predecessor is dominated, so the repeatable growth is replaced by ω: ${formatMarking(successor)}.`,
                    4,
                    { successor: formatMarking(successor) },
                );
            }

            const duplicate = tree.find((node) => sameMarking(node.marking, successor));
            if (duplicate !== undefined) {
                yield emit(
                    new Map([
                        [currentId, "active"],
                        [duplicate.id, "error"],
                    ]),
                    `${formatMarking(successor)} already appears in the tree; skip it.`,
                    5,
                    { duplicate: formatMarking(successor) },
                );
                continue;
            }

            const id = tree.length;
            tree.push({ id, marking: successor, parent: currentId, transition: transition.name });
            queue.push(id);
            yield emit(
                new Map([
                    [currentId, "active"],
                    [id, "highlight"],
                ]),
                `Attach ${formatMarking(successor)} as a child of ${formatMarking(current.marking)}.`,
                6,
                { nodes: tree.length, successor: formatMarking(successor) },
            );
        }
    }

    const coveringIds = covering();
    const coverable = coveringIds.length > 0;
    const finalStates = new Map<number, EntityState>(
        coveringIds.map((id) => [id, "sorted"] as [number, EntityState]),
    );
    yield emit(
        finalStates,
        coverable
            ? `Target ${formatMarking(target)} is coverable: ${formatMarking((tree[coveringIds[0] as number] as TreeNode).marking)} dominates it.`
            : `Target ${formatMarking(target)} is not coverable from ${formatMarking(INITIAL)}.`,
        7,
        { coverable, nodes: tree.length, target },
    );
}

const module: AlgorithmModule = {
    id: "karp-miller-coverability",
    name: "Karp-Miller Coverability",
    category: "searching",
    complexity: { time: "exponential in places", space: "O(nodes · places)" },
    defaultInput: { target: [0, 0, 1] },
    visualType: "tree",
    run,
    pseudocode: [
        "start the coverability tree at the initial marking M0",
        "pick an unprocessed marking M from the tree",
        "for each transition t enabled at M",
        "compute the successor marking M' = M - in(t) + out(t)",
        "if an ancestor A satisfies A ≤ M': set to ω each place where M' exceeds A",
        "if M' already appears in the tree: skip it",
        "else attach M' as a child of M",
        "done: report whether any marking covers the target",
    ],
    education: {
        intuition:
            "The reachable markings of a Petri net can be infinite. Karp-Miller tames them by noticing that if a marking is at least as large as one of its ancestors, the run between them can be repeated and the extra tokens grow without bound. Marking those places ω captures exactly the unbounded behavior, and the resulting tree is finite.",
        invariants: [
            "Every node is reachable from its parent by firing the labeled transition.",
            "ω marks a place that can be made arbitrarily large along a repeatable cycle.",
            "For coverability, the tree is a faithful over-approximation: if it says no, the target is unreachable.",
        ],
        correctness:
            "If the target is reachable, its marking lies on some path in the tree, and acceleration only increases places, so a node covering it remains. Conversely, if a node covers the target, the ω entries stand for repeatable growth, so the net can be driven to a marking dominating the target. Hence the final comparison decides coverability exactly.",
        complexityRationale:
            "Each node stores one number per place, and the number of nodes is finite by the well-quasi-ordering of markings but can be exponential in the number of places. Testing enabledness and firing is O(places) per transition, so the total is exponential in the worst case.",
        uses: [
            "Verifying mutual exclusion and boundedness of concurrent protocols",
            "Checking whether a workflow can accumulate an unbounded resource",
            "Teaching the difference between reachability and coverability",
        ],
        references: [
            "Karp and Miller, Parallel Program Schemata, Journal of Computer and System Sciences, 1969",
            "Esparza and Nielsen, Decidability Issues for Petri Nets, Journal of Information Processing and Cybernetics, 1994",
        ],
        workedExample:
            "For a with t1: a to b, t2: b to a, and t3: b to b + c from (1,0,0), expanding (0,1,0) by t3 gives (0,1,1), which dominates its ancestor (0,1,0), so c becomes ω. The target c ≥ 1 is therefore coverable, while a ≥ 2 is not, because a + b stays 1.",
    },
};

export default module;
