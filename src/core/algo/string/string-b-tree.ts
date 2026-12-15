/**
 * string-b-tree.ts – String B-tree Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A String B-tree indexes a text so that substring queries become a B-tree
 * search. The suffixes of the text are sorted into a suffix array and stored in
 * the leaves of a B-tree; each internal node keeps, for every child after the
 * first, the smallest suffix in that child as a separator key. Searching for a
 * pattern compares it against the separators to choose a child, descends to a
 * leaf, and then scans the contiguous run of suffixes that start with the
 * pattern. This is the external-memory string index used by databases and
 * full-text search engines.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) to build, O(m log_B n + occ) to search
 *   Space: O(n) for the suffixes and the tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tree frames show nodes as circles, labeled with suffix positions.
 *   - The search path is BLUE (visited), the current node YELLOW (comparing).
 *   - Matching leaves are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every suffix appears in exactly one leaf, in sorted order.
 *   - An internal key is the minimum suffix of its child.
 *   - All occurrences of a pattern form one contiguous suffix-array range.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** One node of the String B-tree. */
interface BNode {
    id: string;
    keys: number[];
    children: BNode[];
    positions: number[];
    leaf: boolean;
    level: number;
}

/** Maximum number of children of a node. */
const ORDER = 4;

/** Compare two suffixes of `text` starting at positions a and b. */
function compareSuffixes(text: string, a: number, b: number): number {
    const sa = text.slice(a);
    const sb = text.slice(b);
    if (sa < sb) return -1;
    if (sa > sb) return 1;
    return a - b;
}

/** The smallest suffix position in a subtree. */
function firstPosition(node: BNode): number {
    return node.leaf ? (node.positions[0] ?? 0) : firstPosition(node.children[0] as BNode);
}

/**
 * Flatten the tree into node entities for the tree layout.
 *
 * @param root Tree root.
 * @param activeId Node being compared.
 * @param pathIds Nodes already visited on the search path.
 * @param matchIds Nodes that contain a reported match.
 */
function makeNodes(root: BNode, activeId: string, pathIds: Set<string>, matchIds: Set<string>): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const walk = (node: BNode, parentId: string | null): void => {
        const label = node.leaf
            ? node.positions.map((position) => `@${position}`).join(" ")
            : node.keys.map((position) => `@${position}`).join(" | ");
        let state: EntityState = "idle";
        if (node.id === activeId) state = "comparing";
        else if (matchIds.has(node.id)) state = "sorted";
        else if (pathIds.has(node.id)) state = "visited";
        entities.push({
            id: node.id,
            type: "node",
            label,
            value: node.id,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: parentId ?? "root", level: node.level, leaf: node.leaf },
        });
        for (const child of node.children) walk(child, node.id);
    };
    walk(root, null);
    return entities;
}

/**
 * The String B-tree generator.
 *
 * @param input `{ text, pattern }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; pattern?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "mississippi";
    const pattern = typeof task.pattern === "string" ? task.pattern : "issi";
    const n = text.length;

    let step = 0;
    const treeFrame = (description: string, codeLineNumber: number, root: BNode, activeId = "", pathIds = new Set<string>(), matchIds = new Set<string>(), extra: VisualFrame["meta"] = {}): VisualFrame => ({
        stepNumber: step++,
        entities: makeNodes(root, activeId, pathIds, matchIds),
        edges: [],
        description,
        codeLineNumber,
        layout: "tree",
        meta: { text, pattern, ...extra },
    });
    const textFrame = (description: string, codeLineNumber: number, result: string, meta: VisualFrame["meta"] = {}): VisualFrame => ({
        stepNumber: step++,
        entities: makeCharacters(`${text} / ${pattern}`).map((char) => ({ ...char, state: "comparing" as EntityState })),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { text, pattern, result, ...meta },
    });

    yield textFrame(`Index "${text}" and search for "${pattern}".`, 0, "start");

    const suffixArray = Array.from({ length: n + 1 }, (_, i) => i).sort((a, b) => compareSuffixes(text, a, b));
    yield textFrame(
        `Sorted suffixes: ${suffixArray.map((position) => `@${position}`).join(" ")}.`,
        0,
        suffixArray.join(" "),
        { suffixArray },
    );

    // Bulk-load the leaves.
    let id = 0;
    const leaves: BNode[] = [];
    for (let i = 0; i < suffixArray.length; i += ORDER - 1) {
        leaves.push({
            id: `n${id++}`,
            keys: [],
            children: [],
            positions: suffixArray.slice(i, i + ORDER - 1),
            leaf: true,
            level: 0,
        });
    }
    if (leaves.length === 0) {
        leaves.push({ id: `n${id++}`, keys: [], children: [], positions: [], leaf: true, level: 0 });
    }

    // Build the internal levels bottom-up.
    let levelNodes = leaves;
    let level = 0;
    const internalLevels: BNode[][] = [];
    while (levelNodes.length > 1) {
        const parents: BNode[] = [];
        for (let i = 0; i < levelNodes.length; i += ORDER) {
            const children = levelNodes.slice(i, i + ORDER);
            const keys = children.slice(1).map((child) => firstPosition(child));
            parents.push({ id: `n${id++}`, keys, children, positions: [], leaf: false, level: level + 1 });
        }
        levelNodes = parents;
        level += 1;
        internalLevels.push(levelNodes);
    }
    const root = levelNodes[0] as BNode;

    yield treeFrame(
        `Leaves hold the sorted suffixes; the tree has ${level + 1} level(s).`,
        1,
        root,
        "",
        new Set(),
        new Set(leaves.map((leaf) => leaf.id)),
    );
    for (let depth = 0; depth < internalLevels.length; depth += 1) {
        const nodes = internalLevels[depth] ?? [];
        yield treeFrame(
            `Built internal level ${depth + 1} with ${nodes.length} node(s).`,
            2,
            root,
            "",
            new Set(),
            new Set(nodes.map((node) => node.id)),
        );
    }

    // Walk down the tree.
    const pathIds = new Set<string>();
    let node = root;
    yield treeFrame(`Start at the root and compare "${pattern}" with its separators.`, 3, root, root.id, pathIds);

    while (!node.leaf) {
        pathIds.add(node.id);
        let index = 0;
        while (index < node.keys.length) {
            const key = node.keys[index] as number;
            if (text.slice(key) <= pattern) index += 1;
            else break;
        }
        const child = node.children[index] as BNode;
        yield treeFrame(
            `Separators ${node.keys.map((key) => `@${key}`).join(", ") || "(none)"}: choose child ${index} (${child.id}).`,
            4,
            root,
            child.id,
            pathIds,
        );
        node = child;
    }
    pathIds.add(node.id);

    // Find the first suffix in this leaf that is at least the pattern.
    let offset = 0;
    for (const leaf of leaves) {
        if (leaf === node) break;
        offset += leaf.positions.length;
    }
    let lower = offset;
    const countInLeaf = node.positions.length;
    let lo = 0;
    let hi = countInLeaf;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        const position = node.positions[mid] as number;
        const suffix = text.slice(position);
        if (suffix < pattern) lo = mid + 1;
        else hi = mid;
    }
    lower = offset + lo;
    yield treeFrame(
        `Reached leaf ${node.id}; the first suffix at least "${pattern}" is at index ${lower}.`,
        5,
        root,
        node.id,
        pathIds,
    );

    // Scan forward through the suffix array for the contiguous match run.
    const matches: number[] = [];
    const matchIds = new Set<string>();
    let leafIndex = leaves.indexOf(node);
    let scanned = 0;
    outer: for (; leafIndex < leaves.length; leafIndex += 1) {
        const leaf = leaves[leafIndex] as BNode;
        for (let i = 0; i < leaf.positions.length; i += 1) {
            const position = leaf.positions[i] as number;
            if (offset + i < lower) continue;
            scanned += 1;
            if (text.startsWith(pattern, position)) {
                matches.push(position);
                matchIds.add(leaf.id);
            } else {
                break outer;
            }
        }
        offset += leaf.positions.length;
        yield treeFrame(
            `Scanned ${scanned} suffix(es); ${matches.length} match(es) so far.`,
            6,
            root,
            leaf.id,
            pathIds,
            matchIds,
        );
    }

    yield treeFrame(
        matches.length > 0
            ? `"${pattern}" occurs at ${matches.join(", ")}.`
            : `"${pattern}" does not occur in "${text}".`,
        7,
        root,
        "",
        pathIds,
        matchIds,
        { matches },
    );

    yield treeFrame(
        `Search complete: ${matches.length} occurrence(s), ${pathIds.size} tree node(s) visited.`,
        8,
        root,
        "",
        pathIds,
        matchIds,
        { matches, visited: pathIds.size, suffixArray },
    );
}

/** The String B-tree module, registered with the engine. */
const module: AlgorithmModule = {
    id: "string-b-tree",
    name: "String B-tree",
    category: "string",
    complexity: { time: "O(m log_B n + occ)", space: "O(n)" },
    // A repetitive text produces several contiguous matches.
    defaultInput: { text: "mississippi", pattern: "issi" },
    visualType: "tree",
    run,
    pseudocode: [
        "build every suffix of the text and sort them",
        "store the sorted suffixes in the leaves of a B-tree",
        "keep the first suffix of each child as a separator",
        "start at the root and compare the pattern with the separators",
        "descend into the child whose range can contain the pattern",
        "in the leaf, find the first suffix at least the pattern",
        "scan forward while suffixes still start with the pattern",
        "report every matching suffix position",
        "done: return the matches",
    ],
    education: {
        intuition:
            "Sorting all suffixes puts every occurrence of a pattern next to its siblings: a prefix match is an interval in the suffix array. A B-tree over that array lets a search skip whole disk pages by comparing the pattern with one separator per child. Once the right leaf is reached, the answer is a short forward scan.",
        invariants: [
            "The leaves list the suffixes in lexicographic order.",
            "Each internal key equals the smallest suffix in the child to its right.",
            "The suffixes that start with a pattern form one contiguous range.",
        ],
        correctness:
            "Because the suffix array is sorted, all suffixes with a given prefix are contiguous: if suffix x and suffix z share the prefix and x < y < z, then y must share it too. The separator keys are the minima of their children, so comparing the pattern with them routes the search to the first child whose range could contain the lower bound. The forward scan stops at the first suffix that does not start with the pattern, which by contiguity is the end of the range. Every position in the range is a real occurrence, and no occurrence outside it exists.",
        complexityRationale:
            "Building the suffix array by comparison sort costs O(n log n) comparisons, each up to O(n) in the worst case for a naive sort, and the tree has O(n) nodes. A search visits one node per level, O(log_B n) levels, doing O(m) character comparisons per separator, then scans the occ reported suffixes. Space is linear in the text and the tree.",
        uses: [
            "Full-text indexes in databases and search engines",
            "External-memory substring search on large documents",
            "Suffix-array-backed genome browsers",
        ],
        references: [
            "Ferragina, P. & Grossi, R. (1999). The String B-tree: a new data structure for string search in external memory and its applications. Journal of the ACM 46(2), 236–280",
            "Manber, U. & Myers, G. (1993). Suffix arrays: a new method for on-line string searches. SIAM Journal on Computing 22(5), 935–948",
            "Bayer, R. & McCreight, E. (1972). Organization and maintenance of large ordered indexes. Acta Informatica 1, 173–189",
        ],
        workedExample:
            'For "mississippi" the suffixes at positions 1, 4, 7, and 10 start with "issi", so the search reports 1, 4, 7, 10 after descending to the leaf that contains the first of them.',
    },
};

export default module;
