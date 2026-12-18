/**
 * poset-dimension.ts - Poset Dimension via Minimum Realizer
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The dimension of a finite poset is the smallest number of linear extensions
 * whose intersection is exactly the poset. Every incomparable pair must be
 * ordered one way in some extension and the other way in another, so the
 * problem becomes a set cover: each linear extension "covers" one direction of
 * every incomparable pair, and a realizer is a smallest cover. This module
 * closes the relation, enumerates linear extensions, and solves that cover
 * exactly with a subset DP.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n! + 2^R * L) for R directed requirements and L extensions
 *   Space: O(2^R + L * n) for the DP table and the extensions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Poset elements are nodes; the Hasse diagram uses directed edges.
 *   - Each linear extension frame lists the order in its caption.
 *   - The final realizer extensions are highlighted CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A chain has dimension one.
 *   - An antichain on at least two elements has dimension two.
 *   - The standard example on six elements has dimension three.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Relation = [string, string];

const EXTENSION_CAP = 5000;
const REQUIREMENT_CAP = 22;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { elements?: string[]; lessThan?: Relation[] } | null) ?? {};
    const elements = task.elements ?? ["a1", "a2", "a3", "b1", "b2", "b3"];
    const relations = task.lessThan ?? [
        ["a1", "b2"],
        ["a1", "b3"],
        ["a2", "b1"],
        ["a2", "b3"],
        ["a3", "b1"],
        ["a3", "b2"],
    ];
    const n = elements.length;
    const index = new Map(elements.map((e, i) => [e, i] as const));
    const nodes = makeGraphNodes(elements);
    const byId = new Map(nodes.map((node) => [node.id, node]));

    const less = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    for (const [a, b] of relations) {
        const ia = index.get(a);
        const ib = index.get(b);
        if (ia !== undefined && ib !== undefined && ia !== ib) less[ia][ib] = true;
    }

    const hasse: Array<{ i: number; j: number }> = [];
    let edges: VisualEdge[] = [];

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    if (n === 0) {
        yield snap("Empty poset - the dimension is zero.", 0, { dimension: 0 });
        return;
    }

    yield snap(`Read ${n} element(s) and ${relations.length} strict relation(s).`, 0, {
        elements: n,
        relations: relations.length,
    });
    step += 1;

    for (let k = 0; k < n; k += 1) {
        for (let i = 0; i < n; i += 1) {
            if (!less[i][k]) continue;
            for (let j = 0; j < n; j += 1) {
                if (less[k][j]) less[i][j] = true;
            }
        }
    }
    if (less.some((row, i) => row[i])) {
        yield snap("The relation contains a cycle, so it is not a partial order.", 0, {
            valid: false,
        });
        return;
    }
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            if (!less[i][j]) continue;
            let cover = true;
            for (let k = 0; k < n; k += 1) {
                if (k !== i && k !== j && less[i][k] && less[k][j]) {
                    cover = false;
                    break;
                }
            }
            if (cover) hasse.push({ i, j });
        }
    }
    edges = hasse.map(({ i, j }) => ({
        id: `edge-${elements[i]}-${elements[j]}`,
        sourceId: `node-${elements[i]}`,
        targetId: `node-${elements[j]}`,
        label: "",
        state: "idle" as EntityState,
        directed: true,
    }));
    const closurePairs = less.reduce(
        (acc, row) => acc + row.reduce((a, b) => a + (b ? 1 : 0), 0),
        0,
    );
    for (const node of nodes) node.state = "visited";
    yield snap(
        `Transitive closure has ${closurePairs} ordered pair(s); the Hasse diagram has ${hasse.length} cover edge(s).`,
        1,
        { closurePairs, hasseEdges: hasse.length },
    );
    step += 1;

    // Enumerate linear extensions by filling positions with available elements.
    const extensions: number[][] = [];
    const used = new Array<boolean>(n).fill(false);
    const order: number[] = [];
    let truncated = false;
    const rec = (): void => {
        if (extensions.length >= EXTENSION_CAP) {
            truncated = true;
            return;
        }
        if (order.length === n) {
            extensions.push([...order]);
            return;
        }
        for (let v = 0; v < n; v += 1) {
            if (used[v]) continue;
            let ready = true;
            for (let u = 0; u < n; u += 1) {
                if (less[u][v] && !used[u]) {
                    ready = false;
                    break;
                }
            }
            if (!ready) continue;
            used[v] = true;
            order.push(v);
            rec();
            order.pop();
            used[v] = false;
        }
    };
    rec();
    // shortcut: cap extensions for factorial blow-up; dimension is exact below the cap.

    const frameCap = 40;
    for (let e = 0; e < Math.min(extensions.length, frameCap); e += 1) {
        for (const node of nodes) node.state = "visited";
        const ext = extensions[e];
        ext.forEach((v, position) => {
            const node = byId.get(`node-${elements[v]}`);
            if (node) {
                node.state = position === 0 ? "comparing" : "visited";
                node.metadata.position = position;
            }
        });
        yield snap(`Linear extension ${e + 1}: ${ext.map((v) => elements[v]).join(" < ")}.`, 2, {
            order: ext.map((v) => elements[v]).join(">"),
            extensions: extensions.length,
        });
        step += 1;
    }
    if (extensions.length > frameCap) {
        yield snap(`... ${extensions.length - frameCap} more linear extension(s) generated.`, 2, {
            extensions: extensions.length,
        });
        step += 1;
    }

    const incomparable: Array<[number, number]> = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            if (!less[i][j] && !less[j][i]) incomparable.push([i, j]);
        }
    }
    const reqIndex = new Map<string, number>();
    for (const [a, b] of incomparable) {
        reqIndex.set(`${a}<${b}`, reqIndex.size);
        reqIndex.set(`${b}<${a}`, reqIndex.size);
    }
    const requirementCount = reqIndex.size;

    const coverMasks: number[] = extensions.map((ext) => {
        const position = new Map(ext.map((v, p) => [v, p] as const));
        let mask = 0;
        for (const [a, b] of incomparable) {
            const key =
                (position.get(a) as number) < (position.get(b) as number)
                    ? `${a}<${b}`
                    : `${b}<${a}`;
            mask |= 1 << (reqIndex.get(key) as number);
        }
        return mask;
    });
    yield snap(`Encoded ${extensions.length} extension(s) by the directed pairs they satisfy.`, 3, {
        encoded: extensions.length,
        requirements: requirementCount,
        truncated,
    });
    step += 1;

    for (const node of nodes) node.state = "unvisited";
    yield snap(
        `${incomparable.length} incomparable pair(s): both directions must appear in the realizer.`,
        4,
        { incomparablePairs: incomparable.length, requirements: requirementCount },
    );
    step += 1;

    const fullMask = requirementCount === 0 ? 0 : (1 << requirementCount) - 1;
    let dimension = 0;
    let realizer: number[][] = [];
    let exact = !truncated;

    if (requirementCount === 0) {
        dimension = 1;
        realizer = extensions.length > 0 ? [extensions[0]] : [];
    } else if (requirementCount <= REQUIREMENT_CAP) {
        const size = 1 << requirementCount;
        const dp = new Int32Array(size).fill(1_000_000_000);
        const choice = new Int32Array(size).fill(-1);
        const previous = new Int32Array(size).fill(-1);
        dp[0] = 0;
        for (let mask = 0; mask < size; mask += 1) {
            if (dp[mask] >= 1_000_000_000) continue;
            for (let e = 0; e < coverMasks.length; e += 1) {
                const nextMask = mask | coverMasks[e];
                if (nextMask === mask) continue;
                if (dp[nextMask] > dp[mask] + 1) {
                    dp[nextMask] = dp[mask] + 1;
                    choice[nextMask] = e;
                    previous[nextMask] = mask;
                }
            }
        }
        if (dp[fullMask] < 1_000_000_000) {
            dimension = dp[fullMask];
            let mask = fullMask;
            while (mask !== 0) {
                const e = choice[mask];
                if (e < 0) break;
                realizer.unshift(extensions[e]);
                mask = previous[mask];
            }
        } else {
            exact = false;
        }
    } else {
        exact = false;
    }

    if (realizer.length === 0 && requirementCount > 0) {
        // Greedy fallback for very large requirement sets.
        exact = false;
        realizer = [];
        let uncovered = fullMask;
        while (uncovered !== 0) {
            let bestExtension = -1;
            let bestCover = 0;
            for (let e = 0; e < coverMasks.length; e += 1) {
                const gained = coverMasks[e] & uncovered;
                const count = gained
                    .toString(2)
                    .split("")
                    .filter((c) => c === "1").length;
                if (count > bestCover) {
                    bestCover = count;
                    bestExtension = e;
                }
            }
            if (bestExtension < 0 || bestCover === 0) break;
            realizer.push(extensions[bestExtension]);
            uncovered &= ~coverMasks[bestExtension];
        }
        dimension = realizer.length;
    }

    yield snap(
        `Set cover over ${requirementCount} requirement(s) gives a realizer of size ${dimension}${exact ? "" : " (upper bound: search capped)"}.`,
        5,
        { dimension, exact },
    );
    step += 1;

    yield snap(
        exact
            ? `The poset dimension is ${dimension}.`
            : `The poset dimension is at most ${dimension}; the search was capped so this is not proven minimal.`,
        6,
        { dimension, exact },
    );
    step += 1;

    for (const node of nodes) node.state = "unvisited";
    for (const edge of edges) edge.state = "path";
    for (const ext of realizer) {
        for (const v of ext) {
            const node = byId.get(`node-${elements[v]}`);
            if (node) node.state = "sorted";
        }
    }
    yield snap(
        `Realizer: ${realizer.map((ext) => `(${ext.map((v) => elements[v]).join(" < ")})`).join(" and ")}.`,
        7,
        {
            dimension,
            realizer: realizer.map((ext) => ext.map((v) => elements[v]).join(">")).join(";"),
            realizerSize: realizer.length,
            incomparablePairs: incomparable.length,
            exact,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A linear extension is a total order that respects the poset. Intersecting several of them can only produce a relation between pairs that every extension agrees on, and any incomparable pair needs one extension for each direction. The dimension is the fewest extensions whose intersection is the original poset.",
        invariants: [
            "Every extension respects all relations of the poset.",
            "An incomparable pair needs one extension in each direction.",
            "The intersection of the realizer equals the transitive closure.",
        ],
        correctness:
            "For any pair a <= b in the poset, every linear extension puts a before b, so the intersection contains the poset. For an incomparable pair, a realizer covers both directed requirements, so some extension puts a first and another puts b first, and the intersection does not relate them. Hence the realizer's intersection is exactly the poset, and the minimum cover size is the dimension.",
        complexityRationale:
            "Generating linear extensions costs up to n! work, and the subset DP over R directed requirements considers 2^R masks times the number of extensions. Storing the extensions and the DP arrays uses O(2^R + L * n) space.",
        uses: [
            "Measuring the order complexity of scheduling and preference data",
            "Recognizing posets of small dimension",
            "Analyzing the standard examples that separate dimension from other poset parameters",
        ],
        references: [
            "Dushnik and Miller, Partially Ordered Sets, 1941",
            "Trotter, Combinatorics and Partially Ordered Sets, 1992",
        ],
        workedExample:
            "The standard example on six elements has ai below bj exactly when i differs from j. Any two linear extensions leave some ai and bi comparable in the same direction, so two extensions cannot realize it, while three can, giving dimension three.",
    },
    id: "poset-dimension",
    name: "Poset Dimension",
    category: "graph",
    complexity: { time: "O(n! + 2^R * L)", space: "O(2^R + L * n)" },
    defaultInput: {
        elements: ["a1", "a2", "a3", "b1", "b2", "b3"],
        lessThan: [
            ["a1", "b2"],
            ["a1", "b3"],
            ["a2", "b1"],
            ["a2", "b3"],
            ["a3", "b1"],
            ["a3", "b2"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the elements and the strict order relations",
        "compute the transitive closure of the relation",
        "generate every linear extension consistent with the order",
        "encode each extension by the directed incomparable pairs it satisfies",
        "for every incomparable pair, both directions must appear in the realizer",
        "find the smallest set of encoded extensions covering all directions",
        "the size of that set is the poset dimension",
        "output the realizer extensions and the dimension",
    ],
};

export default module;
