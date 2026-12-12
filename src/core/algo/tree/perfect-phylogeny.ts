/**
 * perfect-phylogeny.ts – Perfect Phylogeny from Binary Characters
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A perfect phylogeny is a tree on a set of taxa in which every character
 * changes at most once. For binary characters this has a clean criterion: the
 * set of taxa carrying a 1 for a character must be a clade, so two characters
 * are compatible exactly when their 1-sets are nested or disjoint. If every
 * pair passes, those 1-sets form a laminar family and the tree is simply the
 * containment tree of that family.
 *
 * The algorithm first collects each character's 1-set, tests all pairs, and
 * then assembles the clades from largest to smallest so that every parent is
 * created before its children.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(t · c + c^2 · t) for t taxa and c characters
 *   Space: O(t · c) for the matrix and clade sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Taxa are leaves, drawn in ORANGE (visited) once placed.
 *   - The clade being added is YELLOW (comparing).
 *   - Conflicting characters are RED (error).
 *   - The finished phylogeny is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A character with an empty or full 1-set imposes no constraint.
 *   - Equal 1-sets are compatible and may be grouped on one edge.
 *   - The pairwise nesting test is necessary and sufficient for binary data.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** Input shape: taxa plus a taxa-by-character binary matrix. */
interface PhylogenyInput {
    taxa?: string[];
    matrix?: number[][];
}

type PhylogenyExtra = Record<
    string,
    number | string | boolean | number[] | string[] | Array<number | string>
>;

/**
 * The perfect phylogeny generator.
 *
 * @param input `{ taxa, matrix }` – matrix[t][c] is 1 when taxon t has
 *        character c.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PhylogenyInput | null) ?? {};
    const taxa = task.taxa ?? ["A", "B", "C", "D", "E"];
    const matrix = task.matrix ?? [
        [1, 0, 0, 1],
        [1, 0, 0, 0],
        [0, 1, 0, 0],
        [0, 1, 1, 0],
        [0, 1, 1, 0],
    ];
    const characterCount = Math.max(0, ...matrix.map((row) => row.length));

    const nodes = new Map<string, VisualEntity>();
    const edges: VisualEdge[] = [];
    let step = 0;

    const snap = (
        description: string,
        line: number,
        extra: PhylogenyExtra = {},
        options: { final?: boolean; error?: boolean } = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [...nodes.values()].map((node) => ({
            ...node,
            state: options.error
                ? node.state === "comparing"
                    ? "error"
                    : node.state
                : options.final
                  ? "sorted"
                  : node.state,
        })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta: {
            taxa: taxa.length,
            characters: characterCount,
            feasible: !options.error,
            ...extra,
        },
    });

    // ---- Frame 0: taxa as isolated leaves. ----
    for (const taxon of taxa) {
        nodes.set(`node-${taxon}`, {
            id: `node-${taxon}`,
            type: "node",
            label: taxon,
            value: taxon,
            state: "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: "root" },
        });
    }
    yield snap(`Read ${taxa.length} taxa and ${characterCount} binary characters.`, 0);

    // ---- Line 1: the 1-set of every character. ----
    const sets: string[][] = [];
    for (let c = 0; c < characterCount; c += 1) {
        const members = taxa.filter((_, t) => matrix[t]?.[c] === 1);
        sets.push(members);
        for (const node of nodes.values()) {
            node.state =
                node.id.startsWith("node-clade") || node.id === "node-root"
                    ? node.state
                    : members.includes(node.id.slice(5))
                      ? "comparing"
                      : "unvisited";
        }
        yield snap(`Character ${c} has 1-set {${members.join(",") || "∅"}}.`, 1, {
            character: c,
            setSize: members.length,
        });
    }
    for (const node of nodes.values()) {
        node.state = "idle";
    }

    // ---- Lines 2-4: pairwise nesting. ----
    const isSubset = (a: string[], b: string[]): boolean => a.every((x) => b.includes(x));
    let conflict: [number, number] | null = null;
    for (let i = 0; i < sets.length && conflict === null; i += 1) {
        for (let j = i + 1; j < sets.length; j += 1) {
            const a = sets[i] ?? [];
            const b = sets[j] ?? [];
            for (const node of nodes.values()) {
                const taxon = node.id.slice(5);
                node.state = a.includes(taxon) || b.includes(taxon) ? "comparing" : "unvisited";
            }
            yield snap(
                `Compare characters ${i} and ${j}: {${a.join(",")}} vs {${b.join(",")}}.`,
                2,
            );
            const overlap = a.filter((x) => b.includes(x));
            const nested = isSubset(a, b) || isSubset(b, a);
            if (overlap.length > 0 && !nested) {
                conflict = [i, j];
                yield snap(
                    `Characters ${i} and ${j} overlap without nesting – no perfect phylogeny exists.`,
                    3,
                    { conflict: [i, j] },
                    { error: true },
                );
                break;
            }
        }
    }
    if (conflict !== null) {
        return;
    }
    for (const node of nodes.values()) {
        node.state = "idle";
    }
    yield snap("No pair overlaps without nesting – the conflict rule never fires.", 3);
    yield snap("Every pair is nested or disjoint – the 1-sets form a laminar family.", 4);

    // ---- Line 5: the root clade. ----
    nodes.set("node-root", {
        id: "node-root",
        type: "node",
        label: `{${taxa.join(",")}}`,
        value: "root",
        state: "comparing",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { parentId: "root" },
    });
    yield snap("Create the root clade holding every taxon.", 5);

    // ---- Line 6: distinct clades, largest first. ----
    const keyOf = (members: string[]): string => [...members].sort().join("|");
    const cladeMap = new Map<string, string[]>();
    for (const members of sets) {
        if (members.length > 0 && members.length < taxa.length) {
            cladeMap.set(keyOf(members), members);
        }
    }
    const clades = [...cladeMap.values()].sort((a, b) => {
        if (b.length !== a.length) {
            return b.length - a.length;
        }
        return keyOf(a).localeCompare(keyOf(b));
    });
    const cladeId = (members: string[]): string => `node-clade-${[...members].sort().join("")}`;
    const parentFor = (members: string[]): string => {
        let bestId = "node-root";
        let bestSize = taxa.length;
        let bestKey = [...taxa].sort().join("|");
        for (const other of clades) {
            if (other.length <= members.length || !members.every((x) => other.includes(x))) {
                continue;
            }
            const key = keyOf(other);
            if (
                other.length < bestSize ||
                (other.length === bestSize && key.localeCompare(bestKey) < 0)
            ) {
                bestId = cladeId(other);
                bestSize = other.length;
                bestKey = key;
            }
        }
        return bestId;
    };
    for (const members of clades) {
        const parent = parentFor(members);
        nodes.set(cladeId(members), {
            id: cladeId(members),
            type: "node",
            label: `{${members.join(",")}}`,
            value: members.join(","),
            state: "comparing",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: parent },
        });
        edges.push({
            id: `edge-${parent}-${cladeId(members)}`,
            sourceId: parent,
            targetId: cladeId(members),
            label: "",
            state: "idle",
            directed: false,
        });
        yield snap(`Attach clade {${members.join(",")}} under its smallest strict superset.`, 6, {
            clade: members.join(","),
        });
        for (const node of nodes.values()) {
            if (node.id === cladeId(members)) {
                node.state = "sorted";
            }
        }
    }

    // ---- Line 7: attach every taxon to its smallest containing clade. ----
    for (const taxon of taxa) {
        let parent = "node-root";
        let parentSize = taxa.length + 1;
        for (const members of clades) {
            if (members.includes(taxon) && members.length < parentSize) {
                parent = cladeId(members);
                parentSize = members.length;
            }
        }
        const taxonNode = nodes.get(`node-${taxon}`);
        if (taxonNode) {
            taxonNode.metadata = { parentId: parent };
            taxonNode.state = "visited";
        }
        edges.push({
            id: `edge-${parent}-node-${taxon}`,
            sourceId: parent,
            targetId: `node-${taxon}`,
            label: "",
            state: "idle",
            directed: false,
        });
        yield snap(
            `Place taxon ${taxon} under ${parent === "node-root" ? "the root" : "its clade"}.`,
            7,
            {
                taxon,
            },
        );
    }

    // ---- Line 8: label the edges with the characters that change there. ----
    const edgeLabels: string[] = [];
    for (let c = 0; c < sets.length; c += 1) {
        const members = sets[c] ?? [];
        if (members.length === 0) {
            continue;
        }
        const target =
            members.length === taxa.length
                ? null
                : clades.some((clade) => keyOf(clade) === keyOf(members))
                  ? cladeId(members)
                  : `node-${members[0]}`;
        if (target === null) {
            continue;
        }
        const edge = edges.find((e) => e.targetId === target);
        if (edge) {
            edge.label = edge.label === "" ? `c${c}` : `${edge.label},c${c}`;
            edge.state = "path";
            edgeLabels.push(`c${c} → ${target}`);
        }
    }
    yield snap("Label each edge with the character that changes across it.", 8, { edgeLabels });

    // ---- Line 9: the answer. ----
    yield snap(
        "Done – the tree explains every character with a single change.",
        9,
        {
            clades: clades.length,
        },
        { final: true },
    );
}

/** The perfect phylogeny module, registered with the engine. */
const module: AlgorithmModule = {
    id: "perfect-phylogeny",
    name: "Perfect Phylogeny",
    category: "tree",
    complexity: { time: "O(t · c + c^2 · t)", space: "O(t · c)" },
    defaultInput: {
        taxa: ["A", "B", "C", "D", "E"],
        matrix: [
            [1, 0, 0, 1],
            [1, 0, 0, 0],
            [0, 1, 0, 0],
            [0, 1, 1, 0],
            [0, 1, 1, 0],
        ],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the taxa and the binary character matrix",
        "for each character c, collect S[c] = the taxa with a 1",
        "for each pair c < d, compare S[c] and S[d]",
        "if they overlap but neither contains the other, report no perfect phylogeny",
        "otherwise the 1-sets form a laminar family",
        "create a root clade holding every taxon",
        "attach each distinct clade under its smallest strict superset",
        "attach each taxon under the smallest clade containing it",
        "label each edge with the character that changed there",
        "done: the tree realizes every character with one change",
    ],
    education: {
        intuition:
            "Each binary character splits the taxa into those that have it and those that do not. In a perfect phylogeny a character may change only once, so the taxa with the character must sit together in one connected subtree, a clade. Two clades can coexist only if one contains the other or they are disjoint. When all pairs pass, the clades fit together like nested boxes and the tree is just that nesting.",
        invariants: [
            "Every character's 1-set is a node of the final tree (or the empty/full set, which needs no change).",
            "Two clades in a laminar family are either disjoint or nested.",
            "A taxon's parent is the smallest clade that contains it.",
            "Each edge carries only the characters whose 1-set is exactly the child clade.",
        ],
        correctness:
            "If a perfect phylogeny exists, each character's 1-set is a connected subtree, and two connected subtrees of a tree are always nested or disjoint. So a pair that overlaps without nesting rules the phylogeny out. Conversely, when all 1-sets are laminar, the containment tree has each 1-set as an exact subtree, so every character changes once on the edge entering that clade. The constructed tree therefore realizes all characters, which proves both directions.",
        complexityRationale:
            "Reading the matrix costs O(t·c). There are O(c^2) character pairs and each subset test scans at most t taxa, giving O(t·c^2). Clade containment checks are O(c^2) more with sorted keys, and the tree has at most t + c + 1 nodes, so the space is dominated by the matrix, O(t·c).",
        uses: [
            "Inferring evolutionary trees from binary morphological characters",
            "Haplotype analysis when no recombination is assumed",
            "Testing whether a data set is conflict-free before phylogenetic analysis",
            "Building classification hierarchies from nested presence/absence data",
        ],
        references: [
            "D. Gusfield, Efficient algorithms for inferring evolutionary trees, Networks, 1991",
            "M. Steel, Phylogeny: Discrete and Random Processes in Evolution, SIAM, 2016",
            "J. Felsenstein, Inferring Phylogenies, Sinauer Associates, 2004",
        ],
        workedExample:
            "For taxa A-E with character 0 on {A,B}, character 1 on {C,D,E}, character 2 on {D,E}, and character 3 on {A}, every pair is nested or disjoint. The containment tree is root → {A,B} → A, B and root → {C,D,E} → C, {D,E} → D, E. Character 0 changes on the edge to {A,B}, character 1 on the edge to {C,D,E}, character 2 on the edge to {D,E}, and character 3 on the edge to A.",
    },
};

export default module;
