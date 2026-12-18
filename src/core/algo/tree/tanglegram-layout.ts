/**
 * tanglegram-layout.ts - Tanglegram Layout
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A tanglegram draws two trees over the same leaves facing each other, with
 * each leaf joined to its twin, so disagreement between the trees shows up as
 * crossing lines. The leaf order of the left tree is fixed. The right tree is
 * untangled bottom-up: every node knows the interval of left positions its
 * leaves occupy, and its two children are swapped whenever their intervals are
 * crossed. After the sweep the remaining crossings are counted as inversions
 * between the two leaf orders.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) - the inversion count compares pairs of leaves
 *   Space: O(n) for orders, intervals, and positions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being examined is YELLOW (comparing).
 *   - Swapped nodes are GREEN (sorted).
 *   - Leaf ties that keep their rank are BLUE (path); moved ties are RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Swapping a node's children does not change its interval.
 *   - A fully untangled pair has zero crossings.
 *   - The crossing count equals the inversion count of the two orders.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";

interface TreeSpec {
    root?: string;
    children?: Record<string, string[]>;
}

interface TangleInput {
    left?: TreeSpec;
    right?: TreeSpec;
}

const DEFAULT_LEFT: TreeSpec = {
    root: "L0",
    children: { L0: ["L1", "L2"], L1: ["A", "B"], L2: ["C", "D"] },
};
const DEFAULT_RIGHT: TreeSpec = {
    root: "R0",
    children: { R0: ["R1", "R2"], R1: ["D", "C"], R2: ["B", "A"] },
};
const GAP = 60;
const LEVEL = 45;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TangleInput | null) ?? {};
    const leftSpec = task.left ?? DEFAULT_LEFT;
    const rightSpec = task.right ?? DEFAULT_RIGHT;
    const leftRoot = leftSpec.root ?? "L0";
    const rightRoot = rightSpec.root ?? "R0";
    const leftKids = new Map<string, string[]>(
        Object.entries(leftSpec.children ?? DEFAULT_LEFT.children ?? {}),
    );
    const rightKids = new Map<string, string[]>(
        Object.entries(rightSpec.children ?? DEFAULT_RIGHT.children ?? {}),
    );

    const allNodes = (root: string, kids: Map<string, string[]>): string[] => {
        const out = new Set<string>();
        const walk = (u: string): void => {
            if (out.has(u)) return;
            out.add(u);
            for (const c of kids.get(u) ?? []) walk(c);
        };
        walk(root);
        return [...out];
    };
    const postorder = (root: string, kids: Map<string, string[]>): string[] => {
        const out: string[] = [];
        const seen = new Set<string>();
        const walk = (u: string): void => {
            if (seen.has(u)) return;
            seen.add(u);
            for (const c of kids.get(u) ?? []) walk(c);
            out.push(u);
        };
        walk(root);
        for (const node of allNodes(root, kids)) walk(node);
        return out;
    };
    const leavesOf = (root: string, kids: Map<string, string[]>): string[] => {
        const out: string[] = [];
        const seen = new Set<string>();
        const walk = (u: string): void => {
            if (seen.has(u)) return;
            seen.add(u);
            const ch = kids.get(u) ?? [];
            if (ch.length === 0) {
                out.push(u);
                return;
            }
            for (const c of ch) walk(c);
        };
        walk(root);
        return out;
    };

    const leftOrder = leavesOf(leftRoot, leftKids);
    const pos1 = new Map(leftOrder.map((leaf, i) => [leaf, i]));
    const leftNodes = allNodes(leftRoot, leftKids);
    const rightNodes = allNodes(rightRoot, rightKids);

    const minOf = new Map<string, number>();
    const maxOf = new Map<string, number>();
    const swapped = new Set<string>();

    let step = 0;
    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        active: string | null = null,
    ): VisualFrame => {
        const rightOrder = leavesOf(rightRoot, rightKids);
        const pos2 = new Map(rightOrder.map((leaf, i) => [leaf, i]));

        const place = (
            root: string,
            kids: Map<string, string[]>,
            nodes: string[],
            order: string[],
            side: "left" | "right",
        ) => {
            const leafY = new Map(order.map((leaf, i) => [leaf, i * GAP]));
            const y = new Map<string, number>();
            const depth = new Map<string, number>();
            for (const u of postorder(root, kids)) {
                const ch = kids.get(u) ?? [];
                if (ch.length === 0) {
                    y.set(u, leafY.get(u) ?? 0);
                } else {
                    y.set(u, ch.reduce((sum, c) => sum + (y.get(c) ?? 0), 0) / ch.length);
                }
            }
            const queue: string[] = [root];
            depth.set(root, 0);
            for (let head = 0; head < queue.length; head += 1) {
                const u = queue[head] as string;
                for (const c of kids.get(u) ?? []) {
                    if (depth.has(c)) continue;
                    depth.set(c, (depth.get(u) ?? 0) + 1);
                    queue.push(c);
                }
            }
            return nodes.map((u) => {
                const d = depth.get(u) ?? 0;
                const x = side === "left" ? -180 + d * LEVEL : 180 - d * LEVEL;
                return {
                    id: `${side === "left" ? "L" : "R"}-${u}`,
                    type: "node" as const,
                    label: u,
                    value: u,
                    state: (u === active
                        ? "comparing"
                        : swapped.has(u)
                          ? "sorted"
                          : "idle") as EntityState,
                    x,
                    y: y.get(u) ?? 0,
                    width: 0,
                    height: 0,
                    metadata: { side, depth: d, rank: pos2.get(u) ?? -1 },
                };
            });
        };

        const entities = [
            ...place(leftRoot, leftKids, leftNodes, leftOrder, "left"),
            ...place(rightRoot, rightKids, rightNodes, rightOrder, "right"),
        ];
        const ids = new Set(entities.map((e) => e.id));
        const edges: VisualEdge[] = [];
        const addEdges = (kids: Map<string, string[]>, prefix: "L" | "R") => {
            for (const [parent, ch] of kids) {
                for (const child of ch) {
                    if (ids.has(`${prefix}-${parent}`) && ids.has(`${prefix}-${child}`)) {
                        edges.push({
                            id: `edge-${prefix}-${parent}-${child}`,
                            sourceId: `${prefix}-${parent}`,
                            targetId: `${prefix}-${child}`,
                            label: "",
                            state: "idle",
                            directed: false,
                        });
                    }
                }
            }
        };
        addEdges(leftKids, "L");
        addEdges(rightKids, "R");
        for (const leaf of leftOrder) {
            if (ids.has(`L-${leaf}`) && ids.has(`R-${leaf}`)) {
                edges.push({
                    id: `match-${leaf}`,
                    sourceId: `L-${leaf}`,
                    targetId: `R-${leaf}`,
                    label: "",
                    state: pos1.get(leaf) !== pos2.get(leaf) ? "error" : "path",
                    directed: false,
                });
            }
        }

        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta: { crossings: 0, ...meta },
        };
        step += 1;
        return frame;
    };

    yield snapshot(`Read two trees over the same leaf set.`, 0, {
        leftLeaves: leftOrder.length,
        rightLeaves: rightNodes.length,
    });

    yield snapshot(`Left leaf order: ${leftOrder.join(", ")}.`, 1, {
        leftOrder: leftOrder.join(","),
    });
    yield snapshot(
        `Record left positions: ${leftOrder.map((leaf, i) => `${leaf}=${i}`).join(", ")}.`,
        2,
        { positions: leftOrder.length },
    );

    const rightPost = postorder(rightRoot, rightKids);
    for (const u of rightPost) {
        const ch = rightKids.get(u) ?? [];
        if (ch.length === 0) {
            const p = pos1.get(u) ?? -1;
            minOf.set(u, p);
            maxOf.set(u, p);
            yield snapshot(
                `Leaf ${u} covers the interval [${p}, ${p}] of left positions.`,
                3,
                { node: u, min: p, max: p },
                u,
            );
            continue;
        }
        const mins = ch.map((c) => minOf.get(c) ?? -1);
        const maxs = ch.map((c) => maxOf.get(c) ?? -1);
        const lo = Math.min(...mins);
        const hi = Math.max(...maxs);
        minOf.set(u, lo);
        maxOf.set(u, hi);
        yield snapshot(
            `Node ${u} covers the interval [${lo}, ${hi}].`,
            3,
            {
                node: u,
                min: lo,
                max: hi,
            },
            u,
        );

        if (ch.length >= 2) {
            const first = mins[0] as number;
            const second = mins[1] as number;
            yield snapshot(
                `Compare the children of ${u}: first starts at ${first}, second starts at ${second}.`,
                4,
                { node: u, first, second },
                u,
            );
            if (first > second) {
                rightKids.set(u, [...ch].reverse());
                swapped.add(u);
                yield snapshot(
                    `The intervals are crossed, so swap the children of ${u}.`,
                    5,
                    { node: u, swapped: true },
                    u,
                );
            } else {
                yield snapshot(
                    `The intervals are ordered, so keep the children of ${u}.`,
                    5,
                    {
                        node: u,
                        swapped: false,
                    },
                    u,
                );
            }
        }
    }

    const rightOrder = leavesOf(rightRoot, rightKids);
    const pos2 = new Map(rightOrder.map((leaf, i) => [leaf, i]));
    let crossings = 0;
    for (let i = 0; i < leftOrder.length; i += 1) {
        for (let j = i + 1; j < leftOrder.length; j += 1) {
            const a = pos2.get(leftOrder[i] as string) ?? 0;
            const b = pos2.get(leftOrder[j] as string) ?? 0;
            if (a > b) crossings += 1;
        }
    }
    yield snapshot(`Right leaf order: ${rightOrder.join(", ")}; crossings = ${crossings}.`, 6, {
        crossings,
        rightOrder: rightOrder.join(","),
    });

    yield snapshot(`Done: the tanglegram has ${crossings} crossing(s).`, 7, {
        crossings,
        rightOrder: rightOrder.join(","),
    });
}

const module: AlgorithmModule = {
    id: "tanglegram-layout",
    name: "Tanglegram Layout",
    category: "tree",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { left: DEFAULT_LEFT, right: DEFAULT_RIGHT },
    visualType: "point",
    run,
    pseudocode: [
        "read the two ordered trees over the same leaves",
        "list the leaves of the left tree from left to right",
        "record each leaf's position in that order",
        "for each node of the right tree, compute the position interval of its leaves",
        "compare the intervals of the two children",
        "swap the children when their intervals are crossed",
        "count the crossings as inversions between the two orders",
        "draw the trees facing each other",
    ],
    education: {
        intuition:
            "Put two trees back to back and join each leaf to its twin. If the trees agree, the joins are short parallel lines; where they disagree, the lines cross like a tangled skein. We cannot move the leaves freely because each tree fixes their order, but we can flip the children of any node, which reverses a whole block of leaves. Choosing flips that remove crossings is a local, bottom-up decision.",
        invariants: [
            "Flipping a node's children changes its leaf order but not its interval.",
            "The interval of a node contains the intervals of all its children.",
            "Every leaf appears exactly once in each tree's order.",
        ],
        correctness:
            "The interval of a node is the union of its children's intervals, so swapping children never changes it. If the first child's interval starts after the second's, their leaves are interleaved in the left order, and swapping strictly reduces the number of inversions between the two orders; if it starts before, the two blocks are already ordered with respect to each other. Processing bottom-up ensures each node sees finalized child intervals. The final inversion count is exactly the number of pairs of matching edges whose endpoints appear in opposite orders, which is the tanglegram's crossing number.",
        complexityRationale:
            "Each node is visited once for the interval computation, and each swap is constant work. Counting crossings compares every pair of leaves, which is O(n^2) for n leaves. The orders, intervals, and positions each hold O(n) entries.",
        uses: [
            "Comparing a gene tree with its species tree",
            "Visualizing disagreement between two classifications",
            "Teaching tree rotations as block reversals",
        ],
        references: [
            "F. Buchin, M. Buchin, J. Byrka, M. Nollenburg, Y. Okamoto, R. I. Silveira, and A. Wolff, Drawing (complete) binary tanglegrams, Algorithmica 62 (2012)",
            "K. W. Chu and S. Y. Wong, Fast drawing and comparison of large tanglegrams, IEEE Transactions on Visualization and Computer Graphics 22 (2016)",
            "G. Di Battista, P. Eades, R. Tamassia, and I. G. Tollis, Graph Drawing: Algorithms for the Visualization of Graphs, Prentice Hall, 1999",
        ],
        workedExample:
            "Left leaves are A, B, C, D with positions 0 to 3. The right tree has R1 = [D, C] with interval [2, 3] and R2 = [B, A] with interval [0, 1]. R1 starts after R2, so R1 and R2 swap, giving [A, B, C, D]. R1's own children D and C are crossed and swap to [C, D], and R2's B and A swap to [A, B]. The final right order matches the left order and the crossing count is 0.",
    },
};

export default module;
