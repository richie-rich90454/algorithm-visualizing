/**
 * tree-reconciliation.ts – Gene/Species Tree Reconciliation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A gene tree records how a gene family evolved; a species tree records how
 * the organisms evolved. Reconciling them maps every gene-tree node onto a
 * species and explains the disagreement: when a gene node maps to the same
 * species as one of its children, a duplication happened; when the child maps
 * deeper, the intermediate species have no surviving gene copy, which counts
 * as losses. The classic LCA mapping is enough to compute the duplication and
 * loss score for two trees.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(g * h) – g gene nodes, each LCA costs O(h) species depth
 *   Space: O(g + h) for the trees and mappings
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current gene node is YELLOW (comparing).
 *   - Duplications are PURPLE (pivot); speciations are GREEN (sorted).
 *   - Unprocessed nodes stay GRAY (unvisited).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Pair = [string, string];

interface Task {
    geneEdges?: Pair[];
    geneRoot?: string;
    speciesEdges?: Pair[];
    speciesRoot?: string;
    leafSpecies?: Record<string, string>;
}

const DEFAULT_GENE_EDGES: Pair[] = [
    ["G1", "G2"],
    ["G1", "G3"],
    ["G2", "G4"],
    ["G2", "G5"],
    ["G3", "G6"],
    ["G3", "G7"],
];
const DEFAULT_SPECIES_EDGES: Pair[] = [
    ["S1", "S2"],
    ["S1", "S3"],
    ["S2", "S4"],
    ["S2", "S5"],
    ["S3", "S6"],
    ["S3", "S7"],
];
const DEFAULT_LEAF_SPECIES: Record<string, string> = { G4: "S4", G5: "S4", G6: "S4", G7: "S7" };

/** Build an undirected tree from edges and return parent pointers from a root. */
function rootTree(edges: Pair[], root: string): {
    ids: string[];
    parent: Map<string, string | null>;
    depth: Map<string, number>;
    children: Map<string, string[]>;
} {
    const adjacency = new Map<string, string[]>();
    const add = (a: string, b: string): void => {
        const list = adjacency.get(a) ?? [];
        if (!list.includes(b)) {
            list.push(b);
        }
        adjacency.set(a, list);
    };
    for (const [a, b] of edges) {
        add(a, b);
        add(b, a);
    }
    const ids = [...adjacency.keys()];
    const parent = new Map<string, string | null>(ids.map((id) => [id, null]));
    const depth = new Map<string, number>();
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    if (!adjacency.has(root)) {
        return { ids, parent, depth, children };
    }
    depth.set(root, 0);
    const queue = [root];
    const seen = new Set([root]);
    while (queue.length > 0) {
        const current = queue.shift() as string;
        for (const next of adjacency.get(current) ?? []) {
            if (seen.has(next)) {
                continue;
            }
            seen.add(next);
            parent.set(next, current);
            depth.set(next, (depth.get(current) ?? 0) + 1);
            (children.get(current) as string[]).push(next);
            queue.push(next);
        }
    }
    const ordered = ids.filter((id) => seen.has(id));
    return { ids: ordered, parent, depth, children };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const geneEdges = Array.isArray(task.geneEdges) && task.geneEdges.length > 0 ? task.geneEdges : DEFAULT_GENE_EDGES;
    const speciesEdges =
        Array.isArray(task.speciesEdges) && task.speciesEdges.length > 0 ? task.speciesEdges : DEFAULT_SPECIES_EDGES;
    const geneRoot = typeof task.geneRoot === "string" ? task.geneRoot : "G1";
    const speciesRoot = typeof task.speciesRoot === "string" ? task.speciesRoot : "S1";
    const leafSpecies = new Map<string, string>();
    for (const [leaf, species] of Object.entries(task.leafSpecies ?? DEFAULT_LEAF_SPECIES)) {
        leafSpecies.set(leaf, species);
    }

    const gene = rootTree(geneEdges, geneRoot);
    const species = rootTree(speciesEdges, speciesRoot);
    const geneChildren = gene.children;
    const speciesParent = species.parent;
    const speciesDepth = species.depth;

    const lca = (a: string, b: string): string => {
        let x = a;
        let y = b;
        while ((speciesDepth.get(x) ?? 0) > (speciesDepth.get(y) ?? 0)) {
            x = speciesParent.get(x) ?? x;
        }
        while ((speciesDepth.get(y) ?? 0) > (speciesDepth.get(x) ?? 0)) {
            y = speciesParent.get(y) ?? y;
        }
        while (x !== y) {
            x = speciesParent.get(x) ?? x;
            y = speciesParent.get(y) ?? y;
        }
        return x;
    };
    const distance = (a: string, b: string): number => {
        const common = lca(a, b);
        return (speciesDepth.get(a) ?? 0) + (speciesDepth.get(b) ?? 0) - 2 * (speciesDepth.get(common) ?? 0);
    };

    const mapped = new Map<string, string>();
    const state = new Map<string, EntityState>(gene.ids.map((id) => [id, "unvisited"]));
    let duplications = 0;
    let losses = 0;
    let focus = "";
    let step = 0;

    const snap = (description: string, line: number, meta: Record<string, MetaValue> = {}): VisualFrame => ({
        stepNumber: step++,
        entities: makeTreeNodes(gene.parent, gene.ids).map((node) => ({
            ...node,
            label: mapped.has(node.label) ? `${node.label}:${mapped.get(node.label)}` : node.label,
            state: node.label === focus ? "comparing" : (state.get(node.label) ?? "unvisited"),
            metadata: { ...node.metadata, species: mapped.get(node.label) ?? "" },
        })),
        edges: makeTreeEdges(gene.parent, gene.ids).map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta: {
            duplications,
            losses,
            mapped: Object.fromEntries(mapped),
            ...meta,
        },
    });

    yield snap(
        `Read a gene tree with ${gene.ids.length} nodes and a species tree with ${species.ids.length} species.`,
        0,
        { geneNodes: gene.ids.length, speciesNodes: species.ids.length },
    );

    const postorder: string[] = [];
    const stack: Array<{ id: string; expanded: boolean }> = geneRoot.length > 0 ? [{ id: geneRoot, expanded: false }] : [];
    while (stack.length > 0) {
        const top = stack[stack.length - 1] as { id: string; expanded: boolean };
        if (top.expanded) {
            postorder.push(top.id);
            stack.pop();
            continue;
        }
        top.expanded = true;
        const children = geneChildren.get(top.id) ?? [];
        for (let i = children.length - 1; i >= 0; i -= 1) {
            stack.push({ id: children[i] as string, expanded: false });
        }
    }
    yield snap(`Postorder: ${postorder.join(" ")}.`, 1, { order: postorder.join(" ") });

    for (const node of postorder) {
        focus = node;
        const children = geneChildren.get(node) ?? [];
        let speciesOfNode = "";
        if (children.length === 0) {
            speciesOfNode = leafSpecies.get(node) ?? speciesRoot;
        } else {
            speciesOfNode = mapped.get(children[0] as string) ?? speciesRoot;
            for (let i = 1; i < children.length; i += 1) {
                speciesOfNode = lca(speciesOfNode, mapped.get(children[i] as string) ?? speciesRoot);
            }
        }
        mapped.set(node, speciesOfNode);
        yield snap(
            children.length === 0
                ? `${node} is a leaf, so it maps to its given species ${speciesOfNode}.`
                : `${node} maps to lca(${children.map((child) => mapped.get(child)).join(", ")}) = ${speciesOfNode}.`,
            2,
            { node, species: speciesOfNode },
        );

        const isDuplication = children.some((child) => mapped.get(child) === speciesOfNode);
        if (isDuplication) {
            duplications += 1;
            state.set(node, "pivot");
            yield snap(
                `${node} shares species ${speciesOfNode} with a child: count a duplication.`,
                3,
                { node, species: speciesOfNode, duplication: true },
            );
        } else {
            state.set(node, "sorted");
            yield snap(`${node} maps strictly above its children: a speciation.`, 4, {
                node,
                species: speciesOfNode,
                duplication: false,
            });
        }

        for (const child of children) {
            const childSpecies = mapped.get(child) ?? speciesRoot;
            const gap = distance(childSpecies, speciesOfNode);
            losses += gap;
            yield snap(
                gap === 0
                    ? `${child} already sits at ${speciesOfNode}: no loss.`
                    : `${child} sits at ${childSpecies}: ${gap} species-tree edge(s) up to ${speciesOfNode} count as losses.`,
                5,
                { node, child, from: childSpecies, to: speciesOfNode, gap },
            );
        }
        focus = "";
    }

    yield snap(
        `Totals over the gene tree: ${duplications} duplication(s) and ${losses} loss(es).`,
        6,
        { duplications, losses },
    );
    for (const id of gene.ids) {
        if ((state.get(id) ?? "unvisited") === "unvisited") {
            state.set(id, "sorted");
        }
    }
    yield snap(
        `Reconciliation score: ${duplications} duplication(s), ${losses} loss(es).`,
        7,
        { duplications, losses, score: duplications + losses },
    );
}

const module: AlgorithmModule = {
    id: "tree-reconciliation",
    name: "Tree Reconciliation (Duplication-Loss)",
    category: "tree",
    complexity: { time: "O(g * h)", space: "O(g + h)" },
    defaultInput: {
        geneEdges: DEFAULT_GENE_EDGES,
        geneRoot: "G1",
        speciesEdges: DEFAULT_SPECIES_EDGES,
        speciesRoot: "S1",
        leafSpecies: DEFAULT_LEAF_SPECIES,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the gene tree, the species tree, and the species of each gene leaf",
        "process gene nodes in postorder (children before parent)",
        "species(g) = LCA of the children's species, or the leaf's species",
        "if species(g) equals the species of a child, g is a duplication",
        "otherwise g is a speciation",
        "for each child c, count the species-tree edges from species(c) up to species(g) as losses",
        "sum duplications and losses over every gene node",
        "done: the reconciliation score is (duplications, losses)",
    ],
    education: {
        intuition:
            "The species tree is a timeline of organisms and the gene tree is a timeline of gene copies. Mapping each gene node to the lowest species that can contain it, the LCA mapping, lines the two up. Where a gene splits into two copies inside one species, the explanation is a duplication. Where a child maps far below its parent, the species in between must have carried a gene copy that was later lost. Counting both gives a simple parsimony score for the history.",
        invariants: [
            "A gene node is mapped only after all of its children are mapped.",
            "species(g) is an ancestor (in the species tree) of every child's species.",
            "Every loss counted is a distinct species-tree edge on a child-to-parent path.",
        ],
        correctness:
            "The postorder guarantees that children have species before the parent, and the LCA of the children is the deepest species that can contain the parent's gene, so the mapping is well defined. A child with the same species as its parent means the gene copy split without a speciation, which is exactly a duplication; otherwise the parent maps strictly higher, which is a speciation. The number of species-tree edges skipped on the way up is exactly the number of species that must have carried an unsampled or lost copy, so summing them counts the losses. Adding the per-node counts is therefore the total score of the LCA reconciliation.",
        complexityRationale:
            "There are g gene nodes, and each LCA climbs at most the height h of the species tree twice, so the time is O(g h); a binary-lifting table would reduce a query to O(log h) at the cost of O(h log h) preprocessing. The parent and depth maps for both trees, plus the mapping of gene nodes, use O(g + h) space.",
        uses: [
            "Inferring gene duplication and loss in comparative genomics",
            "Correcting gene trees against species trees",
            "Teaching the LCA mapping underlying full DTL reconciliation",
        ],
        references: [
            "Goodman, Czelusniak, Moore, Romero-Herrera, and Matsuda, Fitting the gene lineage into its species lineage, Systematic Zoology, 1979",
            "Page, Maps between trees and cladistic analysis of historical associations, Systematic Biology, 1994",
            "Bansal, Alm, and Kellis, Efficient algorithms for the reconciliation problem with gene duplication, horizontal transfer and loss, Bioinformatics, 2012",
        ],
        workedExample:
            "With species tree S1(S2(S4, S5), S3(S6, S7)) and gene tree G1(G2(G4, G5), G3(G6, G7)), let G4 and G5 both map to S4. Then G2 maps to S4 and duplicates. If G6 maps to S4 and G7 to S7, G3 maps to S1, with 2 + 2 losses, and G1 then duplicates at S1 with 2 more losses.",
    },
};

export default module;
