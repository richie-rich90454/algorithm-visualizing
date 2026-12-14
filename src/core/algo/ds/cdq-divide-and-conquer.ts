/**
 * cdq-divide-and-conquer.ts - CDQ Divide and Conquer.
 *
 * Counts dominated pairs in three dimensions: after sorting by x, a pair
 * (i, j) with i < j counts when y_i <= y_j and z_i <= z_j. The recursion
 * solves each half, counts cross pairs by sweeping the two y-sorted halves
 * while a Fenwick tree tracks z, then merges the halves by y so every parent
 * sweep is linear.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Point {
    x: number;
    y: number;
    z: number;
    index: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: number[][] } | null) ?? {};
    const raw = task.points ?? [
        [1, 2, 1],
        [2, 1, 2],
        [3, 3, 1],
        [4, 2, 2],
        [5, 1, 1],
        [6, 3, 3],
    ];
    const points: Point[] = raw.map(([x, y, z], index) => ({
        x: x ?? 0,
        y: y ?? 0,
        z: z ?? 0,
        index,
    }));
    points.sort((a, b) => a.x - b.x || a.index - b.index);

    const n = points.length;
    const maxZ = Math.max(1, ...points.map((p) => p.z));
    const bit = new Array<number>(maxZ + 1).fill(0);
    const touched = new Set<number>();

    let step = 0;
    let answer = 0;
    let cross = 0;
    let focus = -1;
    let mode: "insert" | "query" | "none" = "none";
    let left = 0;
    let right = n - 1;
    let mid = -1;

    const bitAdd = (z: number, delta: number): void => {
        for (let i = z; i <= maxZ; i += i & -i) {
            bit[i] = (bit[i] ?? 0) + delta;
        }
    };

    const bitPrefix = (z: number): number => {
        let sum = 0;
        for (let i = z; i > 0; i -= i & -i) {
            sum += bit[i] ?? 0;
        }
        return sum;
    };

    const pointState = (index: number): EntityState => {
        if (index === focus) {
            return mode === "query" ? "comparing" : "sorted";
        }
        if (index < left || index > right) {
            return "unvisited";
        }
        if (mid >= 0 && index <= mid) {
            return "visited";
        }
        if (mid >= 0) {
            return "highlight";
        }
        return "active";
    };

    const entities = (): VisualEntity[] => {
        const cells: VisualEntity[] = points.map((p, index) => ({
            id: `point-${index}`,
            type: "cell" as const,
            label: `${p.x},${p.y},${p.z}`,
            value: p.z,
            state: pointState(index),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, x: p.x, y: p.y, z: p.z },
        }));
        for (let z = 1; z <= maxZ; z += 1) {
            cells.push({
                id: `bit-${z}`,
                type: "cell" as const,
                label: `z${z}:${bit[z] ?? 0}`,
                value: bit[z] ?? 0,
                state: touched.has(z) ? "active" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: z - 1, z },
            });
        }
        return cells;
    };

    const frame = (line: number, description: string): VisualFrame => ({
        stepNumber: step++,
        entities: entities(),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            answer,
            cross,
            left,
            right,
            mid,
            bit: bit.slice(1),
        },
    });

    yield frame(
        0,
        `Sorted ${n} point(s) by x - dominance pairs are counted i < j with y and z no larger.`,
    );

    const cdq = function* (l: number, r: number): Generator<VisualFrame, void, unknown> {
        left = l;
        right = r;
        mid = -1;
        if (l === r) {
            yield frame(1, `Base case [${l}, ${l}] - one point cannot form a pair.`);
            return;
        }
        const m = (l + r) >> 1;
        mid = m;
        yield frame(2, `Split [${l}, ${r}] at ${m} and solve the left half.`);
        yield* cdq(l, m);
        left = l;
        right = r;
        mid = m;
        yield frame(2, `Solve the right half [${m + 1}, ${r}].`);
        yield* cdq(m + 1, r);
        left = l;
        right = r;
        mid = m;

        yield frame(4, "Both halves are y-sorted - sweep them in increasing y order.");
        const before = cross;
        let i = l;
        let j = m + 1;
        while (i <= m && j <= r) {
            const a = points[i]!;
            const b = points[j]!;
            if (a.y <= b.y) {
                focus = i;
                mode = "insert";
                bitAdd(a.z, 1);
                touched.add(a.z);
                yield frame(5, `Left (${a.x},${a.y},${a.z}) enters the Fenwick tree at z=${a.z}.`);
                i += 1;
            } else {
                focus = j;
                mode = "query";
                const counted = bitPrefix(b.z);
                cross += counted;
                yield frame(
                    6,
                    `Right (${b.x},${b.y},${b.z}) counts ${counted} left point(s) with y <= ${b.y} and z <= ${b.z}.`,
                );
                j += 1;
            }
        }
        while (i <= m) {
            const a = points[i]!;
            focus = i;
            mode = "insert";
            bitAdd(a.z, 1);
            touched.add(a.z);
            yield frame(5, `Left (${a.x},${a.y},${a.z}) enters the Fenwick tree at z=${a.z}.`);
            i += 1;
        }
        while (j <= r) {
            const b = points[j]!;
            focus = j;
            mode = "query";
            const counted = bitPrefix(b.z);
            cross += counted;
            yield frame(
                6,
                `Right (${b.x},${b.y},${b.z}) counts ${counted} left point(s) with y <= ${b.y} and z <= ${b.z}.`,
            );
            j += 1;
        }
        answer += cross - before;

        for (let k = l; k <= m; k += 1) {
            bitAdd(points[k]!.z, -1);
        }
        touched.clear();
        focus = -1;
        mode = "none";
        yield frame(7, `Roll back the Fenwick tree - this merge contributed ${cross - before} pair(s).`);

        const merged: Point[] = [];
        let a = l;
        let b = m + 1;
        while (a <= m && b <= r) {
            if (points[a]!.y <= points[b]!.y) {
                merged.push(points[a]!);
                a += 1;
            } else {
                merged.push(points[b]!);
                b += 1;
            }
        }
        while (a <= m) {
            merged.push(points[a]!);
            a += 1;
        }
        while (b <= r) {
            merged.push(points[b]!);
            b += 1;
        }
        for (let k = 0; k < merged.length; k += 1) {
            points[l + k] = merged[k]!;
        }
        yield frame(3, `Merge [${l}, ${r}] by y so the parent sweep stays linear.`);
    };

    if (n > 0) {
        yield* cdq(0, n - 1);
    }
    left = 0;
    right = n - 1;
    mid = -1;
    yield frame(8, `Done - ${answer} dominated pair(s) counted.`);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "CDQ divide and conquer handles offline problems with a time or index dimension. Split the range in half, solve both halves, and count only the pairs that cross the split. For three-dimensional dominance the cross step sweeps the two y-sorted halves and uses a Fenwick tree over z, so each merge costs O(n log n) instead of O(n^2). Merging by y afterward keeps the parent sweep linear.",
        invariants: [
            "After cdq(l, r) returns, points[l..r] are sorted by y.",
            "The running answer already contains every dominated pair fully inside [l, r].",
            "The Fenwick tree is empty at the start and end of every cross-counting step.",
        ],
        correctness:
            "Every pair (i, j) with i < j is separated at exactly one recursion node: the lowest node whose split puts i on the left and j on the right. Sorting by x guarantees x_i <= x_j there. During the y sweep a left point is inserted before any right point with equal or larger y, and the prefix query over z counts exactly the inserted points with z <= z_j. Pairs sharing a half are counted recursively, and the base case has no pair, so the total is exact.",
        complexityRationale:
            "The recurrence is T(n) = 2 T(n/2) + O(n log n): the merge itself is linear and each of the n points performs one Fenwick operation costing O(log n). By the master theorem this is O(n log^2 n). The point array, Fenwick tree, and merge buffer use O(n) space.",
        uses: [
            "Counting three-dimensional dominance pairs in geometry and databases",
            "Optimizing dynamic programming transitions with monotone structure",
            "Offline dynamic connectivity and other problems with a time dimension",
        ],
        references: [
            "Bentley, Multidimensional Divide-and-Conquer, Communications of the ACM, 1980",
            "Fenwick, A New Data Structure for Cumulative Frequency Tables, Software: Practice and Experience, 1994",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 2 (merge sort)",
        ],
        workedExample:
            "For points (1,2,1), (2,1,2), (3,3,1), the split puts the first two on the left. The left half is solved, then the right point (3,3,1) queries the Fenwick tree: only (1,2,1) has y <= 3 and z <= 1, so it adds one pair. The other cross pair from (2,1,2) is rejected because z=2 exceeds 1.",
    },
    id: "cdq-divide-and-conquer",
    name: "CDQ Divide and Conquer",
    category: "data-structures",
    complexity: { time: "O(n log² n)", space: "O(n)" },
    defaultInput: {
        points: [
            [1, 2, 1],
            [2, 1, 2],
            [3, 3, 1],
            [4, 2, 2],
            [5, 1, 1],
            [6, 3, 3],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "sort points by x so every left point precedes every right point",
        "cdq(l, r): if l == r then return",
        "mid ← (l + r) / 2; cdq(l, mid); cdq(mid + 1, r)",
        "merge the two halves in increasing y order",
        "for each point in increasing y order",
        "if the point is from the left half: insert its z into a Fenwick tree",
        "if the point is from the right half: add the prefix count up to its z to the answer",
        "roll back every Fenwick insertion made in this merge",
        "done: the answer counts all i < j with x_i <= x_j, y_i <= y_j, z_i <= z_j",
    ],
};

export default module;
