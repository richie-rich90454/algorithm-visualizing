/**
 * plane-partitions-in-a-box.ts - Plane partitions in an a x b x c box
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A plane partition in an a x b x c box is a b-row by a-column array of
 * integers between 0 and c that weakly decreases along every row and every
 * column. Stacking the entries as columns of unit cubes gives a 3D Young
 * diagram inside the box.
 *
 * Cutting the diagram into horizontal layers turns it into a chain of
 * partitions: layer z is a partition lambda with at most b parts, each at most
 * a, and layer z+1 is contained in layer z. Counting the chains is a DP over
 * the partitions of the base rectangle.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(c * P^2 * b) for P partitions of the a x b rectangle
 *   Space: O(P) for the current and previous layer
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cells of the current partition lambda are PURPLE (visited).
 *   - Cells of a candidate sub-partition mu are BLUE (active).
 *   - Cells that lambda has but mu does not are YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every layer fits inside the previous one, so the stack never exceeds the
 *     box height.
 *   - The count agrees with MacMahon's product formula.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function clampInt(value: number, lo: number, hi: number): number {
    if (!Number.isFinite(value)) {
        return lo;
    }
    return Math.min(hi, Math.max(lo, Math.round(value)));
}

function allPartitions(maxPart: number, length: number): number[][] {
    const result: number[][] = [];
    const current: number[] = [];
    const build = (index: number, cap: number): void => {
        if (index === length) {
            result.push([...current]);
            return;
        }
        for (let value = cap; value >= 0; value -= 1) {
            current.push(value);
            build(index + 1, value);
            current.pop();
        }
    };
    build(0, maxPart);
    return result;
}

function keyOf(partition: number[]): string {
    return partition.join(",");
}

function contains(outer: number[], inner: number[]): boolean {
    return inner.every((value, index) => value <= (outer[index] ?? 0));
}

function layerCells(
    partition: number[],
    columns: number,
    sub?: number[],
): { entities: VisualEntity[]; states: Map<string, EntityState> } {
    const states = new Map<string, EntityState>();
    for (let row = 0; row < partition.length; row += 1) {
        const value = partition[row] ?? 0;
        for (let col = 0; col < columns; col += 1) {
            if (col < value) {
                states.set(`${row},${col}`, "visited");
            }
        }
    }
    if (sub) {
        for (let row = 0; row < sub.length; row += 1) {
            const value = sub[row] ?? 0;
            for (let col = 0; col < columns; col += 1) {
                if (col < value) {
                    states.set(`${row},${col}`, "active");
                } else if (col < (partition[row] ?? 0)) {
                    states.set(`${row},${col}`, "comparing");
                }
            }
        }
    }
    const entities: VisualEntity[] = [];
    for (let row = 0; row < partition.length; row += 1) {
        const value = partition[row] ?? 0;
        for (let col = 0; col < columns; col += 1) {
            const filled = col < value;
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: filled ? String(value) : "",
                value: filled ? value : 0,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return { entities, states };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number; b?: number; c?: number } | null) ?? {};
    const a = clampInt(task.a ?? 2, 1, 3);
    const b = clampInt(task.b ?? 2, 1, 3);
    const c = clampInt(task.c ?? 2, 1, 3);

    const partitions = allPartitions(a, b);
    const keys = partitions.map(keyOf);
    const empty = new Array<number>(b).fill(0);
    let step = 0;

    const frame = (
        line: number,
        description: string,
        partition: number[],
        sub: number[] | undefined,
        meta: Record<string, number | string | number[]>,
    ): VisualFrame => {
        const { entities } = layerCells(partition, a, sub);
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
    };

    yield frame(
        0,
        `Box ${a} x ${b} x ${c}: a ${b}-row by ${a}-column base, heights between 0 and ${c}.`,
        empty,
        undefined,
        { a, b, c },
    );
    step += 1;

    const top = new Array<number>(b).fill(a);
    yield frame(
        1,
        `Rows and columns weakly decrease, so a layer is a partition such as (${top.join(", ")}).`,
        top,
        undefined,
        { partitions: partitions.length },
    );
    step += 1;

    let dp = new Map<string, number>();
    for (const partition of partitions) {
        dp.set(keyOf(partition), 1);
    }

    yield frame(
        2,
        `Layer 1 of ${c}: each of the ${partitions.length} partitions is a valid bottom layer.`,
        empty,
        undefined,
        { layer: 1, partitions: partitions.length },
    );
    step += 1;

    for (const partition of partitions) {
        yield frame(
            3,
            `Layer 1, partition (${partition.join(", ")}): dp = 1.`,
            partition,
            undefined,
            { layer: 1, dp: 1 },
        );
        step += 1;
    }

    for (let layer = 2; layer <= c; layer += 1) {
        yield frame(
            2,
            `Layer ${layer} of ${c}: build each partition from contained ones in layer ${layer - 1}.`,
            empty,
            undefined,
            { layer },
        );
        step += 1;

        const next = new Map<string, number>();
        for (const partition of partitions) {
            let sum = 0;
            for (const candidate of partitions) {
                if (!contains(partition, candidate)) {
                    continue;
                }
                const value = dp.get(keyOf(candidate)) ?? 0;
                sum += value;
                if (layer === 2) {
                    yield frame(
                        4,
                        `mu = (${candidate.join(", ")}) fits in lambda = (${partition.join(", ")}); add dp ${value}.`,
                        partition,
                        candidate,
                        { layer, runningSum: sum },
                    );
                    step += 1;
                }
            }
            next.set(keyOf(partition), sum);
            yield frame(
                3,
                `Lambda = (${partition.join(", ")}): dp = ${sum} over all contained mu.`,
                partition,
                undefined,
                { layer, dp: sum },
            );
            step += 1;
        }
        dp = next;
    }

    const values = [...dp.values()];
    const answer = values.reduce((sum, value) => sum + value, 0);
    yield frame(
        5,
        `Final layer has ${values.length} entries; sum them all.`,
        top,
        undefined,
        { layer: c, entries: values.length },
    );
    step += 1;

    yield frame(
        6,
        `Done: ${answer} plane partitions fit in the ${a} x ${b} x ${c} box.`,
        top,
        undefined,
        { answer },
    );
}

const module: AlgorithmModule = {
    id: "plane-partitions-in-a-box",
    name: "Plane Partitions in a Box",
    category: "dynamic-programming",
    complexity: { time: "O(c\u00b7P\u00b2\u00b7b)", space: "O(P)" },
    defaultInput: { a: 2, b: 2, c: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up an a by b grid; each cell holds a height between 0 and c",
        "rows and columns are weakly decreasing",
        "process layers z = 1..c; a layer is a partition lambda",
        "dp[z][lambda] <- sum over mu contained in lambda of dp[z-1][mu]",
        "enumerate every sub-partition mu of lambda",
        "answer <- sum over lambda of dp[c][lambda]",
        "done: answer counts plane partitions in the box",
    ],
    education: {
        intuition:
            "Think of a plane partition as a pile of cubes in a box. Looking at the pile from above, each horizontal slice is a Young diagram, and higher slices sit inside lower ones. So the 3D object is exactly a nested chain of 2D shapes. Counting the chains layer by layer is much cheaper than listing every array, because many arrays share the same slice.",
        invariants: [
            "Every layer lambda has at most b parts, each between 0 and a, and is weakly decreasing.",
            "Each layer is contained in the previous layer, so the pile stays inside the box.",
            "dp[lambda] after layer z counts the chains of z layers ending at lambda.",
        ],
        correctness:
            "There is a bijection between plane partitions in the box and chains of c nested partitions inside the a by b rectangle: slice the pile at each height. The DP computes the number of chains ending at each partition by summing over all legal predecessors, which is the last-layer recurrence. By induction on the layer, dp holds the exact chain counts, so the final sum over the top layer counts every plane partition once.",
        complexityRationale:
            "There are P partitions of the a by b rectangle, at most the binomial coefficient of a+b choose b. Each of the c layers pairs every partition with every candidate, at a containment check costing O(b), for O(c*P^2*b). Only the previous layer and the current layer are stored, so space is O(P).",
        uses: [
            "Enumerating lozenge tilings of a hexagon with side lengths a, b, c",
            "MacMahon's classical product formula and its proofs",
            "Statistical mechanics on crystal lattice models",
        ],
        references: [
            "MacMahon, 'Memoir on the theory of the partitions of numbers', Philosophical Transactions of the Royal Society (1912)",
            "Stanley, Enumerative Combinatorics, Volume 2, Chapter 7",
            "Krattenthaler, 'Plane partitions in the work of Richard Stanley and his school', 2015",
        ],
        workedExample:
            "For a 2 x 2 x 2 box the six possible layers are (), (1), (2), (1,1), (2,1), (2,2). Layer one gives each one count 1. Layer two sums, for each lambda, the number of contained mu: 1, 2, 3, 3, 5, 6. The total is 20, matching MacMahon's product.",
    },
};

export default module;
