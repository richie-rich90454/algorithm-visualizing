/**
 * graph-cut-image-segmentation.ts – Graph-Cut Image Segmentation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Binary segmentation is posed as energy minimization. Each pixel gets a
 * label (foreground or background). The energy charges a unary cost for the
 * label plus a smoothness cost on every pair of neighboring pixels with
 * different labels. That energy is exactly the capacity of an s-t cut in a
 * graph: source-to-pixel arcs carry the background cost, pixel-to-sink arcs
 * carry the foreground cost, and neighbor arcs carry the smoothness penalty.
 * A max-flow computation therefore returns the globally optimal labeling.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V²·E) with Dinic on this graph, O(E·sqrt(V)) on unit networks
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Pixel CELLS sit on the image grid.
 *   - Foreground pixels are GREEN (sorted), background GRAY (unvisited).
 *   - Pixels touching the cut are YELLOW (highlight).
 *   - Cut neighbor edges are CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The cut value equals the energy of the returned labeling.
 *   - The labeling is globally optimal, not a local refinement.
 *   - Every neighbor edge across the cut is paid exactly once.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Arc {
    to: number;
    cap: number;
    rev: number;
}

interface SegmentationTask {
    rows?: number;
    cols?: number;
    pixels?: number[][];
    lambda?: number;
    maxValue?: number;
}

/**
 * The graph-cut segmentation generator.
 *
 * @param input `{ rows, cols, pixels, lambda, maxValue }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SegmentationTask | null) ?? {};
    const pixels: number[][] = task.pixels ?? [
        [1, 1, 1, 1, 1, 1],
        [1, 1, 8, 8, 1, 1],
        [1, 1, 8, 8, 1, 1],
        [1, 1, 8, 8, 1, 1],
        [1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1],
    ];
    const rows = Math.max(0, Math.min(64, Math.floor(task.rows ?? pixels.length)));
    const cols = Math.max(0, Math.min(64, Math.floor(task.cols ?? pixels[0]?.length ?? 0)));
    const lambda = Math.max(0, Math.floor(task.lambda ?? 3));
    const maxValue = Math.max(1, Math.floor(task.maxValue ?? 10));

    const pixelCount = rows * cols;
    const source = pixelCount;
    const sink = pixelCount + 1;
    const vertexCount = pixelCount + 2;

    const adjacency: Arc[][] = Array.from({ length: vertexCount }, () => []);
    const addEdge = (u: number, v: number, cap: number): void => {
        const forward: Arc = { to: v, cap, rev: adjacency[v]?.length ?? 0 };
        const backward: Arc = { to: u, cap: 0, rev: adjacency[u]?.length ?? 0 };
        adjacency[u]?.push(forward);
        adjacency[v]?.push(backward);
    };

    const valueAt = (r: number, c: number): number =>
        Math.max(0, Math.min(maxValue, pixels[r]?.[c] ?? 0));
    const idAt = (r: number, c: number): number => r * cols + c;

    // Source and sink arcs encode the unary costs.
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const value = valueAt(r, c);
            addEdge(source, idAt(r, c), value);
            addEdge(idAt(r, c), sink, maxValue - value);
        }
    }

    // Smoothness arcs between 4-neighbors (both directions, so a cut pays once).
    const neighborPairs: Array<[number, number]> = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const u = idAt(r, c);
            if (r + 1 < rows) {
                const v = idAt(r + 1, c);
                neighborPairs.push([u, v]);
                addEdge(u, v, lambda);
                addEdge(v, u, lambda);
            }
            if (c + 1 < cols) {
                const v = idAt(r, c + 1);
                neighborPairs.push([u, v]);
                addEdge(u, v, lambda);
                addEdge(v, u, lambda);
            }
        }
    }

    const labels: boolean[] = new Array<boolean>(pixelCount).fill(false);
    let step = 0;

    const snap = (
        message: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const boundary = new Set<number>();
        for (const [a, b] of neighborPairs) {
            if ((labels[a] ?? false) !== (labels[b] ?? false)) {
                boundary.add(a);
                boundary.add(b);
            }
        }
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const id = idAt(r, c);
                const state: EntityState = boundary.has(id)
                    ? "highlight"
                    : labels[id]
                      ? "sorted"
                      : "unvisited";
                entities.push({
                    id: `px-${id}`,
                    type: "cell" as const,
                    label: String(valueAt(r, c)),
                    value: valueAt(r, c),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, label: labels[id] ? "foreground" : "background" },
                });
            }
        }
        const edges: VisualEdge[] = neighborPairs.map(([a, b], index) => ({
            id: `grid-edge-${index}`,
            sourceId: `px-${a}`,
            targetId: `px-${b}`,
            label: String(lambda),
            state: (labels[a] ?? false) !== (labels[b] ?? false) ? "path" : "idle",
            directed: false,
        }));
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description: message,
            codeLineNumber: line,
            layout: "grid",
            meta: { flow: 0, ...extra },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Graph-cut segmentation on a ${rows}×${cols} image – source side means foreground.`,
        0,
    );
    yield snap(`Added source-to-pixel arcs with capacity equal to the background cost.`, 1);
    yield snap(`Added pixel-to-sink arcs with capacity equal to the foreground cost.`, 2);
    yield snap(`Added ${neighborPairs.length} neighbor arcs with smoothness penalty ${lambda}.`, 3);

    const level = new Array<number>(vertexCount).fill(-1);
    const iter = new Array<number>(vertexCount).fill(0);

    const bfs = (): boolean => {
        level.fill(-1);
        level[source] = 0;
        const queue: number[] = [source];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head] ?? 0;
            for (const arc of adjacency[u] ?? []) {
                if (arc.cap > 0 && (level[arc.to] ?? -1) < 0) {
                    level[arc.to] = (level[u] ?? 0) + 1;
                    queue.push(arc.to);
                }
            }
        }
        return (level[sink] ?? -1) >= 0;
    };

    const dfs = (u: number, pushed: number): number => {
        if (u === sink) {
            return pushed;
        }
        const arcs = adjacency[u] ?? [];
        for (; (iter[u] ?? 0) < arcs.length; iter[u] = (iter[u] ?? 0) + 1) {
            const arc = arcs[iter[u] ?? 0];
            if (!arc || arc.cap <= 0 || (level[arc.to] ?? -1) !== (level[u] ?? 0) + 1) {
                continue;
            }
            const amount = dfs(arc.to, Math.min(pushed, arc.cap));
            if (amount > 0) {
                arc.cap -= amount;
                const reverse = adjacency[arc.to]?.[arc.rev];
                if (reverse) {
                    reverse.cap += amount;
                }
                return amount;
            }
        }
        return 0;
    };

    let flow = 0;
    let phases = 0;
    while (bfs()) {
        phases += 1;
        yield snap(
            `BFS built level graph ${phases} – augmenting while a path to the sink exists.`,
            4,
            {
                flow,
                phases,
            },
        );
        iter.fill(0);
        for (;;) {
            const pushed = dfs(source, Number.MAX_SAFE_INTEGER);
            if (pushed === 0) {
                break;
            }
            flow += pushed;
            yield snap(`Augmented ${pushed} unit(s) along a blocking path – flow is ${flow}.`, 4, {
                flow,
                phases,
            });
        }
    }
    yield snap(`No augmenting path remains: the maximum flow ${flow} equals the minimum cut.`, 4, {
        flow,
        phases,
    });

    // Reachable set in the residual graph is the source side of the min cut.
    const reachable = new Array<boolean>(vertexCount).fill(false);
    const stack: number[] = [source];
    reachable[source] = true;
    while (stack.length > 0) {
        const u = stack.pop() ?? 0;
        for (const arc of adjacency[u] ?? []) {
            if (arc.cap > 0 && !reachable[arc.to]) {
                reachable[arc.to] = true;
                stack.push(arc.to);
            }
        }
    }
    for (let id = 0; id < pixelCount; id += 1) {
        labels[id] = reachable[id] ?? false;
    }

    let dataCost = 0;
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const id = idAt(r, c);
            dataCost += labels[id] ? maxValue - valueAt(r, c) : valueAt(r, c);
        }
    }
    const smoothCost =
        lambda *
        neighborPairs.filter(([a, b]) => (labels[a] ?? false) !== (labels[b] ?? false)).length;
    const energy = dataCost + smoothCost;
    const foreground = labels.filter(Boolean).length;

    yield snap(
        `Residual reachability labels ${foreground} pixel(s) as foreground; cut edges are drawn CYAN.`,
        5,
        { energy, dataCost, smoothCost, foreground },
    );
    yield snap(
        `Done: optimal labeling with energy ${energy} = data ${dataCost} + smoothness ${smoothCost}, equal to the min cut ${flow}.`,
        6,
        { energy, dataCost, smoothCost, foreground, minCut: flow },
    );
}

/** The graph-cut segmentation module, registered with the engine. */
const module: AlgorithmModule = {
    id: "graph-cut-image-segmentation",
    name: "Graph-Cut Image Segmentation",
    category: "flow",
    complexity: { time: "O(V²·E) with Dinic", space: "O(V + E)" },
    defaultInput: {
        rows: 6,
        cols: 6,
        pixels: [
            [1, 1, 1, 1, 1, 1],
            [1, 1, 8, 8, 1, 1],
            [1, 1, 8, 8, 1, 1],
            [1, 1, 8, 8, 1, 1],
            [1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1],
        ],
        lambda: 3,
        maxValue: 10,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "build a grid graph with a source s and a sink t",
        "link s to each pixel with the cost of labeling it background",
        "link each pixel to t with the cost of labeling it foreground",
        "link neighboring pixels with a smoothness penalty",
        "run max flow; the minimum cut is the minimum energy",
        "label pixels reachable from s in the residual graph as foreground",
        "done: report the labeling, the cut edges, and the energy",
    ],
    education: {
        intuition:
            "A segmentation is a set of pixels to call foreground. Two forces disagree: pixel evidence prefers one label per pixel, while smoothness prefers neighbors to agree. Encoding those costs as capacities turns the trade-off into a cut, and the cheapest cut is the best compromise.",
        invariants: [
            "Every pixel is on exactly one side of the cut: source side or sink side.",
            "The cut capacity equals the unary cost of the labeling plus the smoothness cost of its boundary.",
            "The residual graph after max flow has no source-to-sink path.",
        ],
        correctness:
            "For any labeling, put foreground pixels on the source side and background on the sink side. The cut then contains exactly the terminal arc for each pixel's label and one copy of each boundary neighbor arc, so its capacity is precisely that labeling's energy. Conversely every cut defines a labeling with the same energy. Min cut therefore equals min energy, and max flow equals min cut by the max-flow min-cut theorem.",
        complexityRationale:
            "The graph has V = pixels + 2 vertices and O(pixels) edges. Dinic runs in O(V²E) for general capacities and faster on unit-capacity networks. Storing the residual graph and the frames costs O(V + E).",
        uses: [
            "Interactive foreground/background selection in photo editing",
            "Medical image organ segmentation",
            "Stereo depth and denoising as pairwise energy minimization",
        ],
        references: [
            "Boykov and Jolly, Interactive Graph Cuts for Optimal Boundary and Region Segmentation of Objects in N-D Images, ICCV 2001",
            "Ford and Fulkerson, Maximal Flow Through a Network, 1956",
            "Kolmogorov and Zabih, What Energy Functions Can Be Minimized via Graph Cuts?, PAMI 2004",
        ],
        workedExample:
            "A bright 2×2 square on a dark background has high background cost for the bright pixels and low foreground cost, so the cut keeps them on the source side. The four boundary arcs are cut, paying the smoothness penalty once each. A darker pixel inside the square would be pulled to the background only if its brightness advantage were smaller than the smoothness cost of separating it.",
    },
};

export default module;
