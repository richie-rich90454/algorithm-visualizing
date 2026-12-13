/**
 * interval-skip-list.ts - Interval Skip List
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Intervals are grouped by left endpoint and stored in a skip list ordered by
 * that endpoint. Each forward pointer remembers the largest right endpoint in
 * the span it covers. A stabbing query for x walks down from the top level:
 * when the next span could contain x it descends without moving, when the next
 * span cannot contain x it skips the whole span, and when it reaches level -1
 * it examines the node and reports the intervals whose right endpoint is at
 * least x. Because a span is skipped only when its maximum is below x, no
 * containing interval is ever skipped.
 *
 * Time:  O((k + 1) log n) for k reported intervals
 * Space: O(n log n) for the forward pointers
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    intervals?: Array<[number, number]>;
    queries?: number[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const intervals = (task.intervals ?? [
        [1, 4],
        [3, 5],
        [6, 9],
        [2, 8],
        [7, 10],
    ]).slice();
    const queries = task.queries ?? [2, 4, 8, 11];

    const order = intervals
        .map((interval, index) => ({ interval, index }))
        .sort((a, b) => a.interval[0] - b.interval[0] || a.interval[1] - b.interval[1]);

    const keys: number[] = [];
    const groups: Array<Array<{ lo: number; hi: number; index: number }>> = [];
    for (const { interval, index } of order) {
        if (keys.length === 0 || keys[keys.length - 1] !== interval[0]) {
            keys.push(interval[0]);
            groups.push([]);
        }
        groups[groups.length - 1]!.push({ lo: interval[0], hi: interval[1], index });
    }
    const n = keys.length;
    const ownEnd = groups.map((group) => group.reduce((m, item) => Math.max(m, item.hi), -Infinity));

    // Header is index 0; node rank r (1-based) is index r and has height
    // 1 + trailing zeros of r.
    const height = [0];
    let maxLevel = 1;
    for (let rank = 1; rank <= n; rank += 1) {
        let zeros = 0;
        let value = rank;
        while (value % 2 === 0) {
            zeros += 1;
            value /= 2;
        }
        const h = 1 + zeros;
        height.push(h);
        maxLevel = Math.max(maxLevel, h);
    }
    height[0] = maxLevel;

    const forward: number[][] = [];
    const spanMax: number[][] = [];
    for (let level = 0; level < maxLevel; level += 1) {
        forward.push(new Array<number>(n + 1).fill(-1));
        spanMax.push(new Array<number>(n + 1).fill(-Infinity));
        const present = [0];
        for (let rank = 1; rank <= n; rank += 1) {
            if ((height[rank] as number) > level) {
                present.push(rank);
            }
        }
        for (let i = 0; i + 1 < present.length; i += 1) {
            const from = present[i] as number;
            const to = present[i + 1] as number;
            forward[level]![from] = to;
            let best = -Infinity;
            for (let rank = from + 1; rank <= to; rank += 1) {
                best = Math.max(best, ownEnd[rank - 1] ?? -Infinity);
            }
            spanMax[level]![from] = best;
        }
        const last = present[present.length - 1] as number;
        if (last !== 0) {
            let best = -Infinity;
            for (let rank = last + 1; rank <= n; rank += 1) {
                best = Math.max(best, ownEnd[rank - 1] ?? -Infinity);
            }
            spanMax[level]![last] = best;
        }
    }

    const results: number[][] = queries.map(() => []);
    const visited = new Set<number>();
    const states = new Map<string, EntityState>();
    let step = 0;

    const entities = (): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let rank = 1; rank <= n; rank += 1) {
            const group = groups[rank - 1] ?? [];
            out.push({
                id: `node-${rank}`,
                type: "cell",
                label: `${keys[rank - 1]}: [${group.map((item) => item.hi).join(",")}] h${height[rank]}`,
                value: keys[rank - 1] ?? 0,
                state: states.get(`node-${rank}`) ?? (visited.has(rank) ? "visited" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: rank - 1, key: keys[rank - 1] ?? 0, ownEnd: ownEnd[rank - 1] ?? 0 },
            });
        }
        queries.forEach((x, index) => {
            out.push({
                id: `query-${index}`,
                type: "cell",
                label: `x=${x} → [${results[index]?.join(",") ?? ""}]`,
                value: x,
                state: states.get(`query-${index}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index, hits: results[index]?.length ?? 0 },
            });
        });
        return out;
    };

    const snap = (
        message: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: message,
            codeLineNumber: line,
            layout: "grid",
            meta: { level: extra.level ?? maxLevel - 1, ...extra },
        };
        step += 1;
        states.clear();
        return frame;
    };

    yield snap(`Group ${intervals.length} interval(s) into ${n} node(s) ordered by left endpoint.`, 0);
    yield snap(`Assign heights from the trailing zeros of each rank: [${height.slice(1).join(", ")}].`, 1);
    yield snap(`Compute span maxima at ${maxLevel} level(s) of forward pointers.`, 2);

    for (const [queryIndex, x] of queries.entries()) {
        states.set(`query-${queryIndex}`, "highlight");
        yield snap(`Query ${x}: start at the header with level ${maxLevel - 1}.`, 3);
        let p = 0;
        let h = maxLevel - 1;
        let examined = -1;
        const examine = (node: number): VisualFrame => {
            examined = node;
            visited.add(node);
            const group = groups[node - 1] ?? [];
            let hits = 0;
            for (const item of group) {
                if (item.lo <= x && item.hi >= x) {
                    results[queryIndex]!.push(item.index);
                    hits += 1;
                }
            }
            states.set(`node-${node}`, hits > 0 ? "sorted" : "comparing");
            return snap(
                `Examine node ${keys[node - 1]} at level 0: ${hits} interval(s) contain ${x}.`,
                6,
            );
        };
        while (p >= 0) {
            if (h < 0) {
                if (p > 0 && examined !== p) {
                    yield examine(p);
                }
                const next = forward[0]?.[p] ?? -1;
                p = next >= 0 && (keys[next - 1] ?? 0) <= x ? next : -1;
                h = 0;
                continue;
            }
            const q = forward[h]?.[p] ?? -1;
            const qKey = q >= 0 ? keys[q - 1] ?? 0 : Infinity;
            if (q >= 0 && qKey <= x && (spanMax[h]?.[p] ?? -Infinity) >= x) {
                states.set(`node-${q}`, "active");
                yield snap(
                    `Level ${h}: span to node ${qKey} may contain ${x} (max ${spanMax[h]?.[p]}), so descend.`,
                    4,
                    { level: h },
                );
                h -= 1;
            } else if (q >= 0 && qKey <= x) {
                if (p > 0 && examined !== p) {
                    yield examine(p);
                }
                states.set(`node-${q}`, "visited");
                yield snap(
                    `Level ${h}: span to node ${qKey} has max ${spanMax[h]?.[p]} < ${x}, so skip it.`,
                    5,
                    { level: h },
                );
                p = q;
            } else {
                h -= 1;
            }
        }
        results[queryIndex]!.sort((a, b) => a - b);
        yield snap(`Query ${x} done: intervals [${results[queryIndex]!.join(", ")}] contain it.`, 7, {
            hits: results[queryIndex]!.length,
            hitList: [...results[queryIndex]!],
        });
    }
}

const module: AlgorithmModule = {
    id: "interval-skip-list",
    name: "Interval Skip List",
    category: "data-structures",
    complexity: { time: "O((k+1) log n)", space: "O(n log n)" },
    defaultInput: {
        intervals: [
            [1, 4],
            [3, 5],
            [6, 9],
            [2, 8],
            [7, 10],
        ],
        queries: [2, 4, 8, 11],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize: sort intervals by left endpoint and group equal starts into nodes",
        "assign node rank r the height 1 + (trailing zeros of r)",
        "for every forward pointer store the maximum right endpoint in its span",
        "query(x): start at the header with level ← top",
        "if the next node starts at or before x and its span maximum is at least x: descend",
        "if the next node starts at or before x but its span maximum is below x: skip the span",
        "at level −1: examine the node and report intervals whose right endpoint is at least x",
        "done: every reported interval contains x",
    ],
    education: {
        intuition:
            "A skip list already gives logarithmic jumps over sorted keys. Adding one number per forward pointer, the largest right endpoint in the span, tells the search whether a whole span can be discarded: if even its largest right endpoint is below x, no interval there can contain x. The search only descends where a hit is still possible.",
        invariants: [
            "Nodes are ordered by left endpoint, so every interval at a node starts at the node key.",
            "A forward pointer's span maximum is the largest right endpoint among the nodes it covers.",
            "Every node with a containing interval lies in a span whose maximum is at least x, so it is never skipped.",
        ],
        correctness:
            "The walk only skips a span when its maximum right endpoint is below x, which proves no interval in that span contains x. Otherwise it descends one level, refining the span without losing it. At level -1 the node is examined directly and each of its intervals is tested with lo ≤ x ≤ hi. Because the span containing any hit always has maximum at least x, the walk reaches every such node, so the reported set is exactly the set of intervals containing x.",
        complexityRationale:
            "Each descent halves the span under consideration, so reaching a hit costs O(log n) levels. Skips advance the pointer without revisiting nodes. With k reported intervals the total is O((k+1) log n) pointer steps, and the forward pointers at every level use O(n log n) memory.",
        uses: [
            "Stabbing queries in calendars, genomics annotations, and IP ranges",
            "Windowed event lookup in simulation",
            "Teaching augmented skip lists",
        ],
        references: [
            "Hanson, 'The Interval Skip List: A Data Structure for Finding All Intervals That Overlap a Point', 1991",
            "Pugh, 'Skip Lists: A Probabilistic Alternative to Balanced Trees', Communications of the ACM, 1990",
        ],
        workedExample:
            "With intervals [1,4], [3,5], [6,9], [2,8], [7,10] grouped at left endpoints 1, 2, 3, 6, 7, a query for 4 skips spans whose maximum is below 4 and examines nodes 1, 2, 3, reporting [1,4], [2,8], [3,5]. The query for 11 skips every span and reports nothing.",
    },
};

export default module;
