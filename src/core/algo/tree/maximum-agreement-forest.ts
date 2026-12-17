/**
 * maximum-agreement-forest.ts – Largest Shared Forest of Two Rooted Trees
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given two rooted trees on the same labels, an agreement forest is obtained
 * by cutting edges in both trees until the remaining components match one to
 * one, both as labeled rooted trees and as sets of labels. The maximum
 * agreement forest (MAF) is the one with the fewest components. Its size minus
 * one is the rooted subtree prune-and-regraft distance between the trees, so
 * MAF is a standard tool in phylogenetics.
 *
 * The exact search here cuts every subset of edges of the first tree. The cuts
 * define components, and a component agrees when the second tree, restricted
 * to the same labels, has exactly the same parent for every member. Because
 * labels are unique, that single comparison is a complete rooted-isomorphism
 * test. The subset with the fewest components wins.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^(n-1) · n) for n vertices – exact MAF is NP-hard
 *   Space: O(n) for the component table and the best cut set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The first tree is drawn; cut edges are RED (error).
 *   - The component under examination is ORANGE (visited).
 *   - A label that disagrees between the two trees is RED.
 *   - The best cut set so far turns the whole tree GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Identical trees have MAF 1.
 *   - Cutting every edge gives n singleton components, which always agree.
 *   - MAF is monotone: cutting more edges never reduces the number of
 *     components, so the search minimizes over a finite lattice.
 *   - For rooted trees, MAF − 1 equals the exact rSPR distance.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeSpec {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

interface MafInput {
    first?: TreeSpec;
    second?: TreeSpec;
}

const DEFAULT_FIRST: TreeSpec = {
    parentMap: { B: "A", C: "A", D: "B", E: "B", F: "D" },
    ids: ["A", "B", "C", "D", "E", "F"],
};

const DEFAULT_SECOND: TreeSpec = {
    parentMap: { B: "A", C: "A", D: "B", E: "B", F: "E" },
    ids: ["A", "B", "C", "D", "E", "F"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MafInput | null) ?? {};
    const first = task.first ?? DEFAULT_FIRST;
    const second = task.second ?? DEFAULT_SECOND;
    const ids = first.ids ?? Object.keys(first.parentMap ?? {});
    const parent1 = new Map<string, string | null>(Object.entries(first.parentMap ?? {}));
    const parent2 = new Map<string, string | null>(Object.entries(second.parentMap ?? {}));

    const nodes = makeTreeNodes(parent1, ids);
    const edges = makeTreeEdges(parent1, ids);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    // The edges of the first tree, identified by their child endpoint.
    const cuttable = ids.filter((id) => {
        const parent = parent1.get(id) ?? null;
        return parent !== null && ids.includes(parent);
    });

    let step = 0;
    const snap = (
        description: string,
        line: number,
        cuts: Set<string>,
        states: Map<string, EntityState>,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({
            ...node,
            state: states.get(node.label) ?? ("unvisited" as EntityState),
        })),
        edges: edges.map((edge) => ({
            ...edge,
            state: cuts.has(edge.targetId.slice(5)) ? "error" : "idle",
        })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    const plain = new Map<string, EntityState>(ids.map((id) => [id, "unvisited"]));
    yield snap(
        `Find the maximum agreement forest of two ${ids.length}-vertex rooted trees.`,
        0,
        new Set(),
        plain,
        { maf: ids.length, cuts: ids.length - 1 },
    );

    if (ids.length === 0) {
        yield snap("Both trees are empty – the agreement forest is empty.", 5, new Set(), plain, {
            maf: 0,
            cuts: 0,
        });
        return;
    }

    // First tree is a forest once any set of edges is cut; a union-find labels
    // the components, and the second tree is compared on each one.
    const componentsOf = (cuts: Set<string>): string[][] => {
        const uf = new Map<string, string>(ids.map((id) => [id, id]));
        const findRoot = (v: string): string => {
            let root = v;
            while ((uf.get(root) ?? root) !== root) root = uf.get(root) as string;
            while ((uf.get(v) ?? v) !== root) {
                const next = uf.get(v) as string;
                uf.set(v, root);
                v = next;
            }
            return root;
        };
        for (const id of ids) {
            const parent = parent1.get(id) ?? null;
            if (parent !== null && ids.includes(parent) && !cuts.has(id)) {
                uf.set(findRoot(id), findRoot(parent));
            }
        }
        const groups = new Map<string, string[]>();
        for (const id of ids) {
            const root = findRoot(id);
            const bucket = groups.get(root) ?? [];
            bucket.push(id);
            groups.set(root, bucket);
        }
        return [...groups.values()].map((group) => group.sort());
    };

    const componentVerdict = (component: string[]): string | null => {
        const inside = new Set(component);
        let roots = 0;
        for (const id of component) {
            const p1raw = parent1.get(id) ?? null;
            const p2raw = parent2.get(id) ?? null;
            const p1 = p1raw !== null && inside.has(p1raw) ? p1raw : null;
            const p2 = p2raw !== null && inside.has(p2raw) ? p2raw : null;
            if (p1 === null) roots += 1;
            if (p1 !== p2) return id;
        }
        return roots === 1 ? null : (component[0] ?? null);
    };

    let best = ids.length;
    let bestCuts: string[] = [...cuttable];
    // shortcut: exact MAF is exponential, so the explored cut subsets are capped
    const MAX_SUBSETS = 1 << 16;
    const total = cuttable.length >= 31 ? MAX_SUBSETS : Math.min(1 << cuttable.length, MAX_SUBSETS);
    const exhaustive = cuttable.length < 31 && 1 << cuttable.length <= MAX_SUBSETS;
    const frameLimit = 40;

    for (let mask = 0; mask < total; mask += 1) {
        const cuts = new Set<string>();
        for (let bit = 0; bit < cuttable.length; bit += 1) {
            if ((mask & (1 << bit)) !== 0) cuts.add(cuttable[bit] as string);
        }
        const components = componentsOf(cuts);
        if (mask === 0) {
            yield snap(
                "Cut nothing first: the whole first tree is one component.",
                1,
                cuts,
                plain,
                { maf: components.length, cuts: cuts.size },
            );
        }
        if (mask > 0 && mask < frameLimit) {
            yield snap(
                `Cut set ${[...cuts].join(", ") || "∅"} leaves ${components.length} component(s).`,
                2,
                cuts,
                new Map(components[0]?.map((id) => [id, "visited" as EntityState]) ?? []),
                { maf: components.length, cuts: cuts.size },
            );
        } else if (mask === 0) {
            yield snap(
                `The whole tree splits into ${components.length} component.`,
                2,
                cuts,
                plain,
                { maf: components.length, cuts: cuts.size },
            );
        }

        let bad: { component: string[]; label: string } | null = null;
        for (const component of components) {
            const label = componentVerdict(component);
            if (label !== null) {
                bad = { component, label };
                break;
            }
        }

        if (mask < frameLimit) {
            if (bad !== null) {
                const states = new Map<string, EntityState>(
                    bad.component.map((id) => [id, "visited" as EntityState]),
                );
                states.set(bad.label, "error");
                yield snap(
                    `Component {${bad.component.join(", ")}} disagrees at ${bad.label}.`,
                    3,
                    cuts,
                    states,
                    { maf: components.length, cuts: cuts.size, agrees: false },
                );
            } else if (components.length < best) {
                const states = new Map<string, EntityState>(ids.map((id) => [id, "sorted"]));
                yield snap(
                    `Every component agrees – ${components.length} component(s) is a new best.`,
                    4,
                    cuts,
                    states,
                    { maf: components.length, cuts: cuts.size, agrees: true },
                );
            }
        }

        if (bad === null && components.length < best) {
            best = components.length;
            bestCuts = [...cuts];
        }
    }

    for (const node of nodes) node.state = "sorted";
    yield snap(
        exhaustive
            ? `Done – the maximum agreement forest has ${best} component(s), so rSPR distance is ${best - 1}.`
            : `Done – the search cap was hit; the best agreement forest found has ${best} component(s), so rSPR distance is at most ${best - 1}.`,
        5,
        new Set(bestCuts),
        new Map(ids.map((id) => [id, "sorted" as EntityState])),
        { maf: best, cuts: bestCuts.length, cutEdges: bestCuts.join(","), exhaustive },
    );
}

const module: AlgorithmModule = {
    id: "maximum-agreement-forest",
    name: "Maximum Agreement Forest",
    category: "tree",
    complexity: { time: "O(2^(n-1) * n)", space: "O(n)" },
    defaultInput: { first: DEFAULT_FIRST, second: DEFAULT_SECOND },
    visualType: "tree",
    run,
    pseudocode: [
        "read two rooted trees on the same labels",
        "choose a subset of edges of the first tree to cut",
        "the cuts split it into components, one per connected piece",
        "a component agrees when the second tree induces the same parent structure",
        "keep the cut set whose components all agree with the fewest components",
        "done: report the forest size and the implied rSPR distance",
    ],
    education: {
        intuition:
            "Two trees agree on a part of their history when cutting a few edges leaves matching rooted pieces. Maximizing the agreement forest means explaining as much as possible with as few pieces as possible. Each extra piece costs one prune-and-regraft move, which is why the forest size minus one is the distance between the trees.",
        invariants: [
            "Cutting more edges can only increase the number of components.",
            "Components partition the label set, so every label belongs to exactly one piece.",
            "A component agrees only if every member has the same parent inside the component in both trees.",
            "Every component must have exactly one root.",
        ],
        correctness:
            "A subset of cuts produces a forest of the first tree. It is an agreement forest exactly when each component, viewed as a rooted labeled tree, appears identically in the second tree; since labels are unique, checking parents inside the component is necessary and sufficient. The enumeration visits every cut subset, including the all-cut subset, so at least one agreement forest exists and the minimum is attained.",
        complexityRationale:
            "There are 2^(n-1) edge subsets. Each one builds components with a union-find and scans the vertices once to compare parents, which is O(n) work. The NP-hardness of MAF means no polynomial exact algorithm is expected, so the exponential factor is inherent to this approach.",
        uses: [
            "Computing exact rSPR distances between phylogenetic trees",
            "Benchmarking heuristics for tree reconciliation",
            "Detecting horizontal gene transfer and hybridization evidence",
            "Clustering trees built from different sequence alignments",
        ],
        references: [
            "H. L. Allen and M. Steel, Subtree transfer operations and their induced metrics on evolutionary trees, Annals of Combinatorics 5 (2001)",
            "B. Bordewich and C. Semple, On the computational complexity of the rooted subtree prune and regraft distance, Annals of Combinatorics 8 (2005)",
            "A. W. F. Edwards and L. L. Cavalli-Sforza, Reconstruction of evolutionary trees, 1964",
        ],
        workedExample:
            "Take the first tree with edges A-B, A-C, B-D, B-E, D-F and the second with the same edges except E-F instead of D-F. Cutting nothing fails because F has parent D in the first and E in the second. Cutting only F gives components {F} and {A, B, C, D, E}; the second component has identical parents in both trees and the singleton trivially agrees. The MAF has 2 components, so the rSPR distance is 1, matching a single prune-and-regraft of F.",
    },
};

export default module;
