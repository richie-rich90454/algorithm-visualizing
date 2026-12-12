/**
 * circle-graph-independent-set-dp.ts - Maximum weight independent set on a
 * circle graph by interval dynamic programming.
 *
 * The vertices are chords of a circle and two chords are adjacent when they
 * cross. Chords that do not cross form an independent set. Cutting the circle
 * at endpoint 0 turns it into a line of 2n endpoints, and crossing is exactly
 * interleaving in that linear order. For an interval [i, j] the left endpoint i
 * is either unused or matched with its unique chord partner k, in which case
 * the rest splits into [i + 1, k - 1] and [k + 1, j]:
 *
 *   best(i, j) = max(best(i + 1, j),
 *                    max over chords (i, k) of weight + best(i + 1, k - 1) + best(k + 1, j)).
 *
 * Time: O(n^3) for n chords. Space: O(n^2) for the memo table.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Chord {
    a: number;
    b: number;
    w: number;
}

const DEFAULT_CHORDS: Chord[] = [
    { a: 0, b: 5, w: 4 },
    { a: 1, b: 7, w: 6 },
    { a: 2, b: 9, w: 3 },
    { a: 3, b: 4, w: 2 },
    { a: 6, b: 8, w: 5 },
];

/** Keep only a valid perfect matching on endpoints 0..2n-1, else use the default. */
function sanitize(raw: Chord[]): Chord[] {
    if (raw.length === 0) return DEFAULT_CHORDS;
    const m = raw.length * 2;
    const seen = new Set<number>();
    for (const c of raw) {
        if (!Number.isInteger(c.a) || !Number.isInteger(c.b)) return DEFAULT_CHORDS;
        if (c.a < 0 || c.b < 0 || c.a >= m || c.b >= m || c.a === c.b) return DEFAULT_CHORDS;
        if (seen.has(c.a) || seen.has(c.b)) return DEFAULT_CHORDS;
        seen.add(c.a);
        seen.add(c.b);
        if (!Number.isFinite(c.w)) return DEFAULT_CHORDS;
    }
    return raw;
}

const module: AlgorithmModule = {
    id: "circle-graph-independent-set-dp",
    name: "Circle Graph Independent Set (Interval DP)",
    category: "dynamic-programming",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { chords: DEFAULT_CHORDS },
    visualType: "point",
    run: function* run(input: unknown): Generator<VisualFrame, void, unknown> {
        const task = (input as { chords?: Chord[] } | null) ?? {};
        const chords = sanitize(Array.isArray(task.chords) ? task.chords : DEFAULT_CHORDS);
        const n = chords.length;
        const m = 2 * n;
        const endpointChord = new Array<number>(m).fill(-1);
        chords.forEach((c, index) => {
            endpointChord[c.a] = index;
            endpointChord[c.b] = index;
        });
        const other = (index: number, endpoint: number): number =>
            chords[index]!.a === endpoint ? chords[index]!.b : chords[index]!.a;

        interface Trace {
            i: number;
            j: number;
            skip: number;
            inside: number;
            right: number;
            candidate: number;
            best: number;
            chord: number;
        }
        const trace: Trace[] = [];
        const memo = new Map<string, number>();
        const solve = (i: number, j: number): number => {
            if (i >= j) return 0;
            const key = `${i},${j}`;
            const cached = memo.get(key);
            if (cached !== undefined) return cached;
            const skip = solve(i + 1, j);
            let best = skip;
            let chosen = -1;
            let inside = 0;
            let right = 0;
            let candidate = -1;
            const ci = endpointChord[i] ?? -1;
            if (ci >= 0) {
                const k = other(ci, i);
                if (k > i && k <= j) {
                    inside = solve(i + 1, k - 1);
                    right = solve(k + 1, j);
                    candidate = chords[ci]!.w + inside + right;
                    if (candidate > best) {
                        best = candidate;
                        chosen = ci;
                    }
                }
            }
            memo.set(key, best);
            trace.push({ i, j, skip, inside, right, candidate, best, chord: chosen });
            return best;
        };

        const answer = solve(0, m - 1);

        let step = 0;
        const frame = (
            i: number,
            j: number,
            chordIndex: number,
            description: string,
            line: number,
            extra: Record<string, number | string | boolean | number[]> = {},
        ): VisualFrame => {
            const entities: VisualEntity[] = [];
            for (let e = 0; e < m; e += 1) {
                const angle = -Math.PI / 2 + (2 * Math.PI * e) / m;
                const state: EntityState = e === i ? "active" : e === j ? "comparing" : "idle";
                entities.push({
                    id: `p-${e}`,
                    type: "node" as const,
                    label: String(e),
                    value: e,
                    state,
                    x: 320 + 240 * Math.cos(angle),
                    y: 260 + 240 * Math.sin(angle),
                    width: 0,
                    height: 0,
                    metadata: { endpoint: e, angle },
                });
            }
            const edges: VisualEdge[] = chords.map((c, index) => {
                const inside = i >= 0 && c.a >= i && c.b <= j;
                return {
                    id: `chord-${index}`,
                    sourceId: `p-${c.a}`,
                    targetId: `p-${c.b}`,
                    label: String(c.w),
                    state: index === chordIndex ? "path" : inside ? "visited" : "idle",
                    directed: false,
                };
            });
            return {
                stepNumber: step++,
                entities,
                edges,
                description,
                codeLineNumber: line,
                layout: "point",
                meta: {
                    chords: n,
                    endpoints: m,
                    intervalLeft: i,
                    intervalRight: j,
                    chord: chordIndex,
                    answer,
                    memoSize: memo.size,
                    ...extra,
                },
            };
        };

        yield frame(-1, -1, -1, `Read ${n} chords on ${m} endpoints with their weights.`, 0);
        yield frame(-1, -1, -1, `Cut the circle at endpoint 0; the endpoints now form a line 0..${m - 1}.`, 1);

        for (const entry of trace) {
            yield frame(
                entry.i,
                entry.j,
                -1,
                `Interval [${entry.i}, ${entry.j}]: skipping endpoint ${entry.i} gives ${entry.skip}.`,
                2,
                { skip: entry.skip, best: entry.best },
            );
            if (entry.chord >= 0) {
                const c = chords[entry.chord]!;
                yield frame(
                    entry.i,
                    entry.j,
                    entry.chord,
                    `Interval [${entry.i}, ${entry.j}]: endpoint ${entry.i} pairs with chord ${c.a}-${c.b}.`,
                    3,
                    { candidate: entry.candidate, best: entry.best },
                );
                yield frame(
                    entry.i,
                    entry.j,
                    entry.chord,
                    `Inside [${entry.i + 1}, ${other(entry.chord, entry.i) - 1}] = ${entry.inside}, right = ${entry.right}; total ${entry.candidate}.`,
                    4,
                    { inside: entry.inside, right: entry.right, candidate: entry.candidate, best: entry.best },
                );
            }
            yield frame(
                entry.i,
                entry.j,
                entry.chord,
                `Memoize best[${entry.i}][${entry.j}] = ${entry.best}.`,
                5,
                { skip: entry.skip, candidate: entry.candidate, best: entry.best },
            );
        }

        yield frame(-1, -1, -1, `Done: the maximum weight independent set is ${answer}.`, 6);
    },
    pseudocode: [
        "read the chords and their endpoint pairs",
        "cut the circle at endpoint zero to get a line of 2n endpoints",
        "for an interval, first try skipping its left endpoint",
        "or match the left endpoint with its chord when the chord stays inside",
        "add the chord weight to the inside and right subintervals",
        "remember each interval's best value",
        "done: the full interval's value is the maximum independent weight",
    ],
    education: {
        intuition:
            "A chord graph is an interval structure once the circle is cut open. The leftmost endpoint of an interval either belongs to no chosen chord or is matched with its unique partner; matching it forbids every chord that crosses it and splits the rest into two smaller intervals. Memoizing those intervals solves the whole circle by divide and conquer.",
        invariants: [
            "best(i, j) is the maximum weight of non-crossing chords fully inside [i, j].",
            "Every chord used by best(i, j) has both endpoints in [i, j].",
            "Intervals are memoized after both branches have been considered.",
        ],
        correctness:
            "For any independent set in [i, j], the left endpoint i is either unused, giving a set counted by best(i + 1, j), or it is matched to its unique partner k, in which case no other chosen chord may cross (i, k), so the rest splits into [i + 1, k - 1] and [k + 1, j]. The recurrence covers both cases exactly once, and induction on interval length proves it returns the optimum. Cutting the circle at endpoint 0 loses no information because crossing is preserved by the linear order.",
        complexityRationale:
            "There are O(n^2) intervals and each tries at most one chord per left endpoint, so the memoized recursion runs in O(n^3) time. The memo table uses O(n^2) space and the chord list O(n).",
        uses: [
            "Selecting non-crossing connections in routing and network design",
            "Maximum independent set on overlap graphs of intervals",
            "Layout problems where crossing links are forbidden",
        ],
        references: [
            "Gavril, Algorithms for a class of circle graphs, Journal of the ACM, 1973",
            "Golumbic, Algorithmic Graph Theory and Perfect Graphs, Chapter 11",
        ],
        workedExample:
            "For chords (0,5,4), (1,7,6), (2,9,3), (3,4,2), (6,8,5), chord (0,5) crosses (1,7) and (2,9), and (1,7) crosses (6,8). Taking (0,5), (3,4), and (6,8) avoids every crossing and weighs 11, which the DP returns; leaving (0,5) out gives at most 10 from (2,9), (3,4), and (6,8).",
    },
};

export default module;
