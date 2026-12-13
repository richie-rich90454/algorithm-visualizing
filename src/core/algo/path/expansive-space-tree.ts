/**
 * expansive-space-tree.ts - Expansive Space Trees (EST)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * EST is a sampling-based motion planner that grows a tree by preferring
 * nodes with large Voronoi regions. Each free cell is assigned to its nearest
 * tree node, a node is chosen with probability proportional to the size of its
 * region, and the tree extends one grid step from it toward a random sample.
 * Nodes in unexplored areas keep large regions, so the tree is pushed outward
 * into new space instead of clustering around the start.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(samples * cells * nodes) for the Voronoi weighting
 *   Space: O(cells + nodes)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tree nodes are PURPLE (visited); the chosen node is YELLOW (comparing).
 *   - The random sample is a PIVOT marker; the new node turns BLUE (active).
 *   - The final start-to-goal path is CYAN (path); blocked cells are RED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Probabilistically complete on a connected free space.
 *   - The Voronoi weighting is what distinguishes EST from RRT, which
 *     expands from the nearest node instead.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface Task {
    rows?: number;
    cols?: number;
    blocked?: Array<[number, number]>;
    start?: [number, number];
    goal?: [number, number];
    samples?: number;
    seed?: number;
}

interface TreeNode {
    r: number;
    c: number;
    parent: number;
}

/** Small deterministic PRNG so the visualization is reproducible. */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * The EST generator.
 *
 * @param input `{ rows, cols, blocked, start, goal, samples, seed }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rows = Math.max(1, Math.floor(task.rows ?? 6));
    const cols = Math.max(1, Math.floor(task.cols ?? 6));
    const blocked = new Set(
        (task.blocked ?? [
            [0, 3],
            [1, 3],
            [2, 3],
            [3, 3],
            [4, 3],
        ]).map(([r, c]) => `${r},${c}`),
    );
    const start: [number, number] = task.start ?? [0, 0];
    const goal: [number, number] = task.goal ?? [rows - 1, cols - 1];
    const samples = Math.max(1, Math.floor(task.samples ?? 120));
    const random = mulberry32(task.seed ?? 7);

    const free: Array<[number, number]> = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            if (!blocked.has(`${r},${c}`)) {
                free.push([r, c]);
            }
        }
    }

    const tree: TreeNode[] = [{ r: start[0], c: start[1], parent: -1 }];
    const treeCells = new Set<string>([`${start[0]},${start[1]}`]);
    let step = 0;
    let reached = false;
    let goalIndex = -1;

    const pathCells = (): Set<string> => {
        const result = new Set<string>();
        if (goalIndex < 0) {
            return result;
        }
        let cursor = goalIndex;
        while (cursor >= 0) {
            const node = tree[cursor];
            if (!node) {
                break;
            }
            result.add(`${node.r},${node.c}`);
            cursor = node.parent;
        }
        return result;
    };

    const frame = (
        description: string,
        line: number,
        options: { sample?: [number, number]; chosen?: number; added?: number } = {},
    ): VisualFrame => {
        const onPath = pathCells();
        const chosen = options.chosen ?? -1;
        const added = options.added ?? -1;
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const key = `${r},${c}`;
                let state: VisualEntity["state"] = "unvisited";
                if (blocked.has(key)) {
                    state = "error";
                } else if (onPath.has(key)) {
                    state = "path";
                } else if (added >= 0 && tree[added]?.r === r && tree[added]?.c === c) {
                    state = "active";
                } else if (chosen >= 0 && tree[chosen]?.r === r && tree[chosen]?.c === c) {
                    state = "comparing";
                } else if (options.sample && options.sample[0] === r && options.sample[1] === c) {
                    state = "pivot";
                } else if (treeCells.has(key)) {
                    state = "visited";
                } else if (goal[0] === r && goal[1] === c) {
                    state = "highlight";
                }
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: blocked.has(key) ? "#" : "",
                    value: blocked.has(key) ? 1 : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c },
                });
            }
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows,
                cols,
                nodes: tree.length,
                sample: options.sample ? `${options.sample[0]},${options.sample[1]}` : "",
                chosen,
                reached,
            },
        };
    };

    yield frame("Start the tree at the start cell.", 0);
    step += 1;

    for (let iteration = 0; iteration < samples && !reached; iteration += 1) {
        yield frame(`Sample ${iteration + 1} of ${samples}.`, 1);
        step += 1;

        const sample = free[Math.floor(random() * free.length)] ?? start;
        yield frame(`Draw target sample (${sample[0]},${sample[1]}).`, 2, { sample });
        step += 1;

        // Voronoi assignment: each free cell votes for its nearest node.
        const weights = Array<number>(tree.length).fill(0);
        for (const [r, c] of free) {
            let nearest = 0;
            let bestDistance = Infinity;
            for (let index = 0; index < tree.length; index += 1) {
                const node = tree[index];
                if (!node) {
                    continue;
                }
                const d = (node.r - r) ** 2 + (node.c - c) ** 2;
                if (d < bestDistance) {
                    bestDistance = d;
                    nearest = index;
                }
            }
            weights[nearest] = (weights[nearest] ?? 0) + 1;
        }

        yield frame("Assign every free cell to its nearest tree node.", 3, { sample });
        step += 1;

        const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
        yield frame(
            `Region sizes: ${weights.map((weight, index) => `#${index}=${weight}`).join(", ")}.`,
            4,
            { sample },
        );
        step += 1;

        let chosen = 0;
        let threshold = random() * Math.max(1, totalWeight);
        for (let index = 0; index < weights.length; index += 1) {
            threshold -= weights[index] ?? 0;
            if (threshold <= 0) {
                chosen = index;
                break;
            }
        }
        const node = tree[chosen] ?? tree[0];
        if (!node) {
            break;
        }
        yield frame(
            `Pick node #${chosen} at (${node.r},${node.c}) with region size ${weights[chosen]}.`,
            5,
            { sample, chosen },
        );
        step += 1;

        const dr = Math.sign(sample[0] - node.r);
        const dc = Math.sign(sample[1] - node.c);
        const options: Array<[number, number]> =
            Math.abs(sample[0] - node.r) >= Math.abs(sample[1] - node.c)
                ? [
                      [node.r + dr, node.c],
                      [node.r, node.c + dc],
                  ]
                : [
                      [node.r, node.c + dc],
                      [node.r + dr, node.c],
                  ];

        yield frame(`Step from (${node.r},${node.c}) toward the sample.`, 6, {
            sample,
            chosen,
        });
        step += 1;

        let added = -1;
        for (const [r, c] of options) {
            if (dr === 0 && dc === 0) {
                break;
            }
            if (r < 0 || r >= rows || c < 0 || c >= cols) {
                continue;
            }
            if (blocked.has(`${r},${c}`) || treeCells.has(`${r},${c}`)) {
                continue;
            }
            added = tree.length;
            tree.push({ r, c, parent: chosen });
            treeCells.add(`${r},${c}`);
            if (r === goal[0] && c === goal[1]) {
                reached = true;
                goalIndex = added;
            }
            break;
        }

        yield frame(
            added >= 0
                ? `Add (${tree[added]?.r},${tree[added]?.c}) to the tree as child of #${chosen}.`
                : "No free unvisited neighbor in the sampled direction; skip.",
            7,
            { sample, chosen, added },
        );
        step += 1;
    }

    const path: string[] = [];
    if (goalIndex >= 0) {
        let cursor = goalIndex;
        while (cursor >= 0) {
            const node = tree[cursor];
            if (!node) {
                break;
            }
            path.push(`${node.r},${node.c}`);
            cursor = node.parent;
        }
        path.reverse();
    }

    yield {
        ...frame(
            reached
                ? `Path from start to goal has ${path.length - 1} step(s).`
                : "No path found within the sample budget.",
            8,
        ),
        meta: {
            rows,
            cols,
            nodes: tree.length,
            sample: "",
            chosen: -1,
            reached,
            distance: Math.max(0, path.length - 1),
            path: path.join(">"),
        },
    };
}

/** The EST module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "RRT expands from the node nearest to a sample, which can leave large unexplored pockets untouched. EST instead asks how much space each node is responsible for. A node in a wide-open region owns many cells and is chosen often; a node crowded by others owns few. This pressure spreads the tree into new territory.",
        invariants: [
            "Every tree node is a free grid cell and every non-root node has a parent closer to the start.",
            "Voronoi weights sum to the number of free cells.",
            "The chosen node is sampled with probability proportional to its region size.",
        ],
        correctness:
            "The planner is probabilistically complete: on a connected free space, every reachable cell has positive probability of being sampled and extended toward, so the goal is eventually reached with probability one. It is not optimal; the returned path is simply the tree path that first reached the goal.",
        complexityRationale:
            "Each iteration assigns every free cell to its nearest of at most S tree nodes, O(cells * S), and stores one node per extension. With S samples the total is O(S * cells * S) time and O(cells + S) space.",
        uses: [
            "Robot motion planning in narrow passages",
            "Protein folding and molecular configuration search",
            "Game AI navigation in high-dimensional state spaces",
        ],
        references: [
            "Hsu, Latombe, and Motwani, Path Planning in Expansive Configuration Spaces, 1999",
            "LaValle, Planning Algorithms, Cambridge University Press, 2006",
        ],
        workedExample:
            "On a 6x6 grid with a wall and one gap, the start owns all cells at first. After extending toward a sample, the region splits: the cell behind the wall belongs to whichever node crossed the gap, so that node keeps being chosen and the tree pushes through the opening instead of milling around the start.",
    },
    id: "expansive-space-tree",
    name: "Expansive Space Trees",
    category: "shortest-path",
    complexity: { time: "O(S²·cells)", space: "O(cells + S)" },
    defaultInput: {
        rows: 6,
        cols: 6,
        blocked: [
            [0, 3],
            [1, 3],
            [2, 3],
            [3, 3],
            [4, 3],
        ],
        start: [0, 0],
        goal: [5, 5],
        samples: 120,
        seed: 7,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the tree with the start cell",
        "repeat for a fixed number of samples:",
        "  draw a random free cell as the target sample",
        "  assign each free cell to its nearest tree node",
        "  weight of a node = size of its Voronoi region",
        "  pick a tree node with probability proportional to its weight",
        "  step from that node one cell toward the sample if the cell is free",
        "  add the new cell to the tree with its parent",
        "done: return the start-to-goal path if the goal joined the tree",
    ],
};

export default module;
