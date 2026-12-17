/**
 * vectorized-execution.ts - Vectorized Query Execution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A row-at-a-time engine runs the whole operator pipeline for one tuple before
 * touching the next one. A vectorized engine instead moves a batch of rows
 * through one operator at a time: the predicate is evaluated over a whole
 * column into a selection mask, the mask is checked for the all-true and
 * all-false fast paths, selected rows are gathered into compacted columns, and
 * the aggregate consumes the compacted batch. This module runs that pipeline
 * over a sales table and groups the selected rows by region.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) work over n rows, with one pass per operator
 *   Space: O(b) for a batch of b rows plus O(g) for g groups
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Five rows of cells: amount, region, selection mask, gathered amounts,
 *     and the running aggregate.
 *   - Selected cells are green, filtered-out cells are dim.
 *   - The metadata carries the mask, the fast-path decision, and the sums.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const AMOUNTS = [80, 55, 90, 70, 10, 70, 45, 60, 10, 20, 30, 40];
const REGIONS = [0, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0, 1];
const THRESHOLD = 50;
const BATCH = 4;

interface BatchState {
    batch: number;
    amounts: number[];
    regions: number[];
    mask: boolean[];
    gathered: number[];
    aggregate: Array<[number, number]>;
}

/** One row of cells for each of the five display rows. */
function makeCells(
    state: BatchState,
    stage: "begin" | "mask" | "fast" | "gather" | "aggregate" | "done",
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < 5; row += 1) {
        for (let col = 0; col < BATCH; col += 1) {
            let label = "";
            let value: number | string = 0;
            let cellState: EntityState = "idle";
            if (row === 0 || row === 1) {
                const source = row === 0 ? state.amounts : state.regions;
                const present = col < source.length;
                value = present ? (source[col] ?? 0) : "";
                label = present ? String(value) : "";
                if (stage === "done") {
                    cellState = present ? "sorted" : "unvisited";
                } else if (present && row === 0 && stage !== "begin") {
                    cellState = state.mask[col] ? "sorted" : "unvisited";
                } else {
                    cellState = present ? "idle" : "unvisited";
                }
            } else if (row === 2) {
                if (stage !== "begin" && col < state.mask.length) {
                    const selected = state.mask[col] ?? false;
                    value = selected ? 1 : 0;
                    label = selected ? "T" : "F";
                    cellState = selected ? "comparing" : "unvisited";
                }
            } else if (row === 3) {
                if (
                    (stage === "gather" || stage === "aggregate" || stage === "done") &&
                    col < state.gathered.length
                ) {
                    value = state.gathered[col] ?? 0;
                    label = String(value);
                    cellState = "sorted";
                }
            } else if (
                (stage === "aggregate" || stage === "done") &&
                col < state.aggregate.length
            ) {
                const entry = state.aggregate[col]!;
                value = entry[1];
                label = `R${entry[0]}:${entry[1]}`;
                cellState = "sorted";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value,
                state: cellState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/** The vectorized execution generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { amounts?: number[]; regions?: number[]; threshold?: number } | null) ?? {};
    const amounts = Array.isArray(task.amounts) ? task.amounts.map(Number) : AMOUNTS;
    const regions = Array.isArray(task.regions) ? task.regions.map(Number) : REGIONS;
    const threshold = Number(task.threshold ?? THRESHOLD);
    const rows = Math.min(amounts.length, regions.length);
    const totals = new Map<number, number>();
    const sortedTotals = (): Array<[number, number]> =>
        [...totals.entries()].sort((a, b) => a[0] - b[0]);

    const state: BatchState = {
        batch: 0,
        amounts: [],
        regions: [],
        mask: [],
        gathered: [],
        aggregate: [],
    };
    const empty = (): BatchState => ({
        batch: 0,
        amounts: [],
        regions: [],
        mask: [],
        gathered: [],
        aggregate: sortedTotals(),
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(empty(), "begin"),
        edges: [],
        description: `Loaded ${rows} rows into column vectors; the predicate is amount >= ${threshold} and the batch size is ${BATCH}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { stage: "setup", rows, batchSize: BATCH, threshold },
    };
    step += 1;

    for (let start = 0; start < rows; start += BATCH) {
        const end = Math.min(start + BATCH, rows);
        state.batch = start / BATCH;
        state.amounts = amounts.slice(start, end);
        state.regions = regions.slice(start, end);
        state.mask = state.amounts.map((amount) => amount >= threshold);
        state.gathered = [];
        state.aggregate = sortedTotals();

        yield {
            stepNumber: step,
            entities: makeCells(state, "begin"),
            edges: [],
            description: `Batch ${state.batch}: rows ${start} to ${end - 1} enter the pipeline as columns.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { stage: "begin", batch: state.batch, start, end },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(state, "mask"),
            edges: [],
            description: `Predicate over the amount column gives the mask [${state.mask.map((bit) => (bit ? 1 : 0)).join(", ")}].`,
            codeLineNumber: 2,
            layout: "grid",
            meta: {
                stage: "mask",
                batch: state.batch,
                mask: state.mask.map((bit) => (bit ? 1 : 0)),
                selected: state.mask.filter(Boolean).length,
            },
        };
        step += 1;

        const selected = state.mask.filter(Boolean).length;
        const fastPath =
            selected === 0 ? "all-false" : selected === state.mask.length ? "all-true" : "mixed";
        yield {
            stepNumber: step,
            entities: makeCells(state, "fast"),
            edges: [],
            description:
                fastPath === "mixed"
                    ? "The mask is mixed, so the general path runs the gather."
                    : `The mask is ${fastPath}, so the engine takes the fast path and skips the gather.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { stage: "fast", batch: state.batch, fastPath },
        };
        step += 1;

        state.gathered = state.amounts.filter((_, index) => state.mask[index]);
        yield {
            stepNumber: step,
            entities: makeCells(state, "gather"),
            edges: [],
            description: `Gather compacts ${selected} selected amount(s) into [${state.gathered.join(", ")}].`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { stage: "gather", batch: state.batch, gathered: [...state.gathered] },
        };
        step += 1;

        state.amounts.forEach((amount, index) => {
            if (state.mask[index]) {
                const region = state.regions[index] ?? 0;
                totals.set(region, (totals.get(region) ?? 0) + amount);
            }
        });
        state.aggregate = sortedTotals();
        const summary = state.aggregate
            .map(([region, total]) => `region ${region} = ${total}`)
            .join(", ");
        yield {
            stepNumber: step,
            entities: makeCells(state, "aggregate"),
            edges: [],
            description: `Hash aggregate absorbs the batch: ${summary}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: {
                stage: "aggregate",
                batch: state.batch,
                aggregate: Object.fromEntries(state.aggregate),
            },
        };
        step += 1;
    }

    const finalAggregate = Object.fromEntries(sortedTotals());
    yield {
        stepNumber: step,
        entities: makeCells(empty(), "done"),
        edges: [],
        description: `Done: the aggregate emits ${JSON.stringify(finalAggregate)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { stage: "done", aggregate: finalAggregate, rows },
    };
}

/** The vectorized execution module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Modern CPUs are fast at doing the same operation to many adjacent values and slow at unpredictable branches. Vectorized execution batches tuples so each operator runs once per batch: a predicate becomes a mask over a whole column, and the mask drives a compacting gather. Amortizing interpretation and branch costs over a batch is why analytical engines outperform row-at-a-time engines.",
        invariants: [
            "The selection mask for a batch equals the predicate applied element-wise to that batch.",
            "Gathering keeps the values whose mask bit is set, in their original order.",
            "The aggregate after a batch equals the scalar group-by sum over all rows seen so far.",
        ],
        correctness:
            "Each operator is a pure function of the batch: the mask is the predicate mapped over the column, the gather is a stable filter, and the aggregate adds the selected keys. Because the mask is computed once and reused, the gather and the aggregate see exactly the rows the scalar predicate would keep. Induction over batches shows the running aggregate equals the scalar group-by over the processed prefix.",
        complexityRationale:
            "Each row is touched a constant number of times per operator, so a full pass is O(n). A batch holds b rows and the aggregate holds g groups, so the working set is O(b + g), which is what makes it cache-friendly.",
        uses: [
            "Columnar analytical query engines",
            "SIMD-friendly filtering and aggregation",
            "Stream processing over micro-batches",
        ],
        references: [
            "MonetDB/X100: Boncz, Zukowski, and Nes, Vectorized Query Execution, 2005",
            "Kersten et al., Everything a Compiled Query Engine Can Do, Vectorized Engines Can Do Better, 2018",
        ],
        workedExample:
            "With amounts [80, 55, 90, 70, 10, 70, 45, 60] and threshold 50, the first batch is all-true, so the fast path skips the gather and the aggregate takes all four rows. The second batch has mask [F, T, F, T], so only 70 and 60 are gathered and added. The final aggregate is region 0 = 135 and region 1 = 290.",
    },
    id: "vectorized-execution",
    name: "Vectorized Query Execution",
    category: "production-systems",
    complexity: { time: "O(n)", space: "O(b + g)" },
    defaultInput: { amounts: AMOUNTS, regions: REGIONS, threshold: THRESHOLD },
    visualType: "grid",
    run,
    pseudocode: [
        "load the columns of the table into a batch of vectors",
        "for each batch of rows",
        "  evaluate the predicate column-wise into a selection mask",
        "  take the all-true or all-false fast path when the mask is uniform",
        "  gather the selected rows into compacted columns",
        "  update the hash aggregate with the selected keys",
        "done: emit the aggregate",
    ],
};

export default module;
