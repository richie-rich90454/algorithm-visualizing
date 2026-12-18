/**
 * myers-diff-ond.ts – Myers Diff O(ND).
 * Educational visualization with deterministic default input.
 * See run() yields for step-by-step frames with American English descriptions.
 *  time: "O(ND)", space: "O(D²)"
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { a?: string; b?: string } | null) ?? {};
    const a = t.a ?? "abcab";
    const b = t.b ?? "acbab";
    const N = a.length;
    const M = b.length;
    let step = 0;
    const F = (
        entities: VisualEntity[],
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { comparisons: 0, matches: [], ...meta },
    });
    const grid = (
        frontier: Map<number, [number, number]>,
        snake: Array<[number, number]> = [],
        path: Set<string> = new Set(),
    ): VisualEntity[] => {
        const snakeSet = new Set(snake.map(([r, c]) => `${r},${c}`));
        const front = new Map([...frontier].map(([k, [r, c]]) => [`${r},${c}`, k]));
        const out: VisualEntity[] = [];
        for (let r = 0; r <= N; r += 1) {
            for (let c = 0; c <= M; c += 1) {
                const key = `${r},${c}`;
                const k = front.get(key);
                const isSnake = snakeSet.has(key);
                const isPath = path.has(key);
                const state: EntityState = isPath
                    ? "sorted"
                    : isSnake
                      ? "path"
                      : k !== undefined
                        ? "comparing"
                        : "idle";
                out.push({
                    id: `cell-${r}-${c}`,
                    type: "cell",
                    label: k !== undefined ? `k${k}` : isSnake ? "S" : isPath ? "•" : ".",
                    value: r + c,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c },
                });
            }
        }
        return out;
    };

    yield F(grid(new Map()), `Myers O(ND) diff "${a}" → "${b}".`, 0);
    step += 1;

    const v = new Map<number, number>();
    v.set(1, 0);
    const trace: Array<Map<number, number>> = [];
    let D = 0;
    let frameCap = 160;
    outer: for (let d = 0; d <= N + M; d += 1) {
        trace.push(new Map(v));
        if (frameCap > 0) {
            yield F(
                grid(new Map()),
                `Increase edit distance to D=${d}, expanding the frontier.`,
                3,
                {
                    d,
                },
            );
            step += 1;
            frameCap -= 1;
        }
        const frontierNow = new Map<number, [number, number]>();
        for (let k = -d; k <= d; k += 2) {
            let x: number;
            if (
                k === -d ||
                (k !== d && (v.get(k - 1) ?? -Infinity) < (v.get(k + 1) ?? -Infinity))
            ) {
                x = v.get(k + 1) ?? 0;
            } else {
                x = (v.get(k - 1) ?? 0) + 1;
            }
            let y = x - k;
            const snake: Array<[number, number]> = [];
            while (x < N && y < M && a[x] === b[y]) {
                snake.push([x, y]);
                x += 1;
                y += 1;
            }
            if (snake.length > 0) {
                snake.push([x, y]);
            }
            v.set(k, x);
            frontierNow.set(k, [x, y]);
            if (frameCap > 0) {
                if (snake.length > 0) {
                    yield F(
                        grid(frontierNow, snake),
                        `Extend the snake on k=${k}: "${a.slice(snake[0]![0], x)}" matches.`,
                        1,
                        { k, x, y },
                    );
                    step += 1;
                    frameCap -= 1;
                }
                if (frameCap > 0) {
                    yield F(
                        grid(frontierNow),
                        `Record furthest x=${x} on diagonal k=${k} (y=${y}).`,
                        2,
                        { k, x, y },
                    );
                    step += 1;
                    frameCap -= 1;
                }
            }
            if (x >= N && y >= M) {
                D = d;
                break outer;
            }
        }
    }

    let x = N;
    let y = M;
    const pathSet = new Set<string>([`${x},${y}`]);
    const ops: string[] = [];
    for (let d = D; d > 0; d -= 1) {
        const prev = trace[d]!;
        const k = x - y;
        const prevK =
            k === -d || (k !== d && (prev.get(k - 1) ?? -Infinity) < (prev.get(k + 1) ?? -Infinity))
                ? k + 1
                : k - 1;
        const prevX = prev.get(prevK) ?? 0;
        const prevY = prevX - prevK;
        while (x > prevX && y > prevY) {
            x -= 1;
            y -= 1;
            ops.unshift(`keep ${a[x]}`);
            pathSet.add(`${x},${y}`);
        }
        if (x === prevX) {
            y -= 1;
            ops.unshift(`+${b[y]}`);
        } else {
            x -= 1;
            ops.unshift(`-${a[x]}`);
        }
        pathSet.add(`${x},${y}`);
    }
    while (x > 0 && y > 0) {
        x -= 1;
        y -= 1;
        ops.unshift(`keep ${a[x]}`);
        pathSet.add(`${x},${y}`);
    }

    yield F(grid(new Map(), [], pathSet), `Shortest script (D=${D}): ${ops.join(" ")}.`, 4, {
        dist: D,
        ops,
    });
    step += 1;
    yield F(grid(new Map(), [], pathSet), `Done, edit distance ${D}.`, 4, { dist: D, ops });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Myers' diff finds the shortest edit script of insertions and deletions between two sequences in time proportional to the number of edits D. It explores edit-distance diagonals, tracking for each diagonal the furthest x reached, and greedily extends snakes of matching characters.",
        invariants: [
            "For edit distance d, frontier[k] stores the largest x reachable on diagonal k, where k = x - y, using d edits.",
            "Extending a snake moves along a diagonal while characters match without increasing d.",
        ],
        correctness:
            "Any edit script of length d corresponds to a path from (0,0) to a frontier; by keeping the furthest x for every k at each d, the algorithm retains enough information to reach the end with the fewest edits. Traceback through the stored frontiers yields a shortest edit script.",
        complexityRationale:
            "Each of the D rounds visits O(D) diagonals, giving O((N+M)D) or O(ND) time where D is the edit distance; storing frontiers for traceback uses O(D^2) space, reducible with divide and conquer.",
        uses: [
            "The diff engine in version-control systems such as git diff",
            "Computing edit scripts in text comparison",
            "Sequence alignment when changes are few",
        ],
        references: [
            "Myers, An O(ND) Difference Algorithm and Its Variations, 1986",
            "GNU diff documentation",
        ],
        workedExample:
            'For a="abcab", b="acbab" the edit distance is 2; a shortest script is keep a, delete b, keep c, insert b, keep a, keep b, and the traceback marks that path through the grid.',
    },
    id: "myers-diff-ond",
    name: "Myers Diff O(ND)",
    category: "string",
    complexity: { time: "O(ND)", space: "O(D²)" },
    defaultInput: { a: "abcab", b: "acbab" },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize furthest reaching x for zero edits",
        "extend snake while characters match diagonally",
        "record furthest x for each diagonal k",
        "increase edit distance D expanding frontier",
        "trace back from end through saved frontiers; emit keep insert and delete operations; report shortest edit script and distance",
    ],
};

export default module;
