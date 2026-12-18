/**
 * struct-field-reordering-dp.ts - Struct Field Reordering.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A struct stores fields back to back, inserting padding so each field starts
 * at a multiple of its alignment. Reordering the fields can shrink the struct
 * without changing any field's size or alignment. With dp[mask] the smallest
 * byte offset after placing the fields in mask,
 *
 *   dp[0] = 0
 *   dp[mask + i] = min(dp[mask + i],
 *                      alignUp(dp[mask], align[i]) + size[i])
 *
 * for every field i not in mask. A smaller offset is always at least as good
 * because alignUp is monotone, so one value per subset suffices. The final
 * struct size rounds dp[full] up to the largest alignment.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n * n)
 *   Space: O(2^n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The subset being extended is YELLOW (comparing).
 *   - Bytes already claimed by placed fields are BLUE then GREEN (sorted).
 *   - Padding bytes stay gray (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - dp[mask] is the minimum offset achievable by any order of mask.
 *   - Placing more fields never decreases the offset.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Field {
    name: string;
    size: number;
    align: number;
}

interface Input {
    fields?: Array<{ name?: string; size?: number; align?: number }>;
}

const DEFAULTS: Field[] = [
    { name: "a", size: 1, align: 1 },
    { name: "b", size: 8, align: 8 },
    { name: "c", size: 4, align: 4 },
    { name: "d", size: 1, align: 1 },
    { name: "e", size: 2, align: 2 },
];

function alignUp(offset: number, alignment: number): number {
    return Math.ceil(offset / alignment) * alignment;
}

function sanitize(input: unknown): Field[] {
    const task = (input as Input | null) ?? {};
    if (!Array.isArray(task.fields) || task.fields.length === 0) return DEFAULTS;
    const fields = task.fields.slice(0, 8).map((raw, i) => {
        const f = (raw as { name?: unknown; size?: unknown; align?: unknown } | null) ?? {};
        return {
            name:
                typeof f.name === "string" && f.name.length > 0
                    ? f.name
                    : String.fromCharCode(97 + i),
            size: Math.max(1, Math.min(8, Math.floor(Number(f.size ?? 1)) || 1)),
            align: Math.max(1, Math.min(8, Math.floor(Number(f.align ?? 1)) || 1)),
        };
    });
    return fields.length > 0 ? fields : DEFAULTS;
}

function makeCells(
    owners: Array<string | null>,
    fields: Field[],
    mask: number,
    candidate: number | null,
): VisualEntity[] {
    const cells: VisualEntity[] = owners.map((owner, k) => {
        const isCandidate = candidate !== null && owner === fields[candidate]?.name;
        const state: EntityState =
            owner === null ? "unvisited" : isCandidate ? "comparing" : "sorted";
        return {
            id: `byte-${k}`,
            type: "cell" as const,
            label: owner ?? "\u00b7",
            value: owner ?? "",
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: k, padding: owner === null },
        };
    });
    fields.forEach((field, i) => {
        const placed = (mask & (1 << i)) !== 0;
        cells.push({
            id: `field-${i}`,
            type: "cell" as const,
            label: `${field.name} ${field.size}/${field.align}`,
            value: field.size,
            state: i === candidate ? "comparing" : placed ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: i, size: field.size, align: field.align, placed },
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const fields = sanitize(input);
    const n = fields.length;
    const full = (1 << n) - 1;
    const maxAlign = fields.reduce((m, f) => Math.max(m, f.align), 1);
    const maxSize = fields.reduce((m, f) => Math.max(m, f.size), 1);

    const dp = new Array<number>(1 << n).fill(Number.POSITIVE_INFINITY);
    const parent = new Array<number>(1 << n).fill(-1);
    dp[0] = 0;
    for (let mask = 0; mask <= full; mask += 1) {
        const offset = dp[mask] ?? Number.POSITIVE_INFINITY;
        if (!Number.isFinite(offset)) continue;
        for (let i = 0; i < n; i += 1) {
            if ((mask & (1 << i)) !== 0) continue;
            const field = fields[i];
            if (!field) continue;
            const start = alignUp(offset, field.align);
            const end = start + field.size;
            const nextMask = mask | (1 << i);
            if (end < (dp[nextMask] ?? Number.POSITIVE_INFINITY)) {
                dp[nextMask] = end;
                parent[nextMask] = i;
            }
        }
    }

    const packed = dp[full] ?? 0;
    const finalSize = alignUp(packed, maxAlign);
    const stripLength = finalSize + maxSize;
    // shortcut: subset DP capped at eight fields, upgrade with branch and bound for larger structs.
    const orderFor = (mask: number): number[] => {
        const order: number[] = [];
        let m = mask;
        while (m > 0) {
            const i = parent[m] ?? -1;
            if (i < 0) break;
            order.push(i);
            m ^= 1 << i;
        }
        return order.reverse();
    };
    const layoutFor = (mask: number): { owners: Array<string | null>; offset: number } => {
        const owners = new Array<string | null>(stripLength).fill(null);
        let offset = 0;
        for (const i of orderFor(mask)) {
            const field = fields[i];
            if (!field) continue;
            const start = alignUp(offset, field.align);
            for (let k = start; k < start + field.size && k < stripLength; k += 1) {
                owners[k] = field.name;
            }
            offset = start + field.size;
        }
        return { owners, offset };
    };

    // Replay the solved table with frames: reset, then let the visual pass rebuild it.
    dp.fill(Number.POSITIVE_INFINITY);
    dp[0] = 0;
    parent.fill(-1);

    let step = 0;
    const empty = new Array<string | null>(stripLength).fill(null);
    yield {
        stepNumber: step,
        entities: makeCells(empty, fields, 0, null),
        edges: [],
        description: `Fields ${fields.map((f) => f.name).join(", ")}: dp[0] = 0, no bytes used yet.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { fields: n, maxAlign },
    };
    step += 1;

    for (let mask = 0; mask <= full; mask += 1) {
        const offset = dp[mask] ?? Number.POSITIVE_INFINITY;
        if (!Number.isFinite(offset)) continue;
        const layout = layoutFor(mask);
        yield {
            stepNumber: step,
            entities: makeCells(layout.owners, fields, mask, null),
            edges: [],
            description: `Subset ${mask} ends at byte ${offset} with order [${orderFor(mask)
                .map((i) => fields[i]?.name)
                .join(", ")}].`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { mask, offset },
        };
        step += 1;

        for (let i = 0; i < n; i += 1) {
            if ((mask & (1 << i)) !== 0) continue;
            const field = fields[i];
            if (!field) continue;
            const start = alignUp(offset, field.align);
            const end = start + field.size;
            const nextMask = mask | (1 << i);
            const owners = [...layout.owners];
            for (let k = start; k < end && k < stripLength; k += 1) owners[k] = field.name;

            yield {
                stepNumber: step,
                entities: makeCells(layout.owners, fields, mask, i),
                edges: [],
                description: `Try ${field.name} next from offset ${offset}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { mask, field: field.name },
            };
            step += 1;
            yield {
                stepNumber: step,
                entities: makeCells(owners, fields, mask, i),
                edges: [],
                description: `Align ${offset} to ${field.align} gives start ${start}; ${field.name} ends at ${end}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { mask, field: field.name, start, end },
            };
            step += 1;
            if (end < (dp[nextMask] ?? Number.POSITIVE_INFINITY)) {
                dp[nextMask] = end;
                parent[nextMask] = i;
                yield {
                    stepNumber: step,
                    entities: makeCells(owners, fields, nextMask, null),
                    edges: [],
                    description: `dp[${nextMask}] <- ${end} by placing ${field.name} last.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { mask: nextMask, offset: end, field: field.name },
                };
                step += 1;
            }
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(layoutFor(full).owners, fields, full, null),
        edges: [],
        description: `Best packing is ${packed} bytes; rounding to alignment ${maxAlign} gives ${finalSize}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { packed, finalSize, maxAlign },
    };
    step += 1;

    const order = orderFor(full);
    for (const i of order) {
        const field = fields[i];
        if (!field) continue;
        yield {
            stepNumber: step,
            entities: makeCells(layoutFor(full).owners, fields, full, i),
            edges: [],
            description: `Traceback keeps ${field.name} (${field.size} bytes, align ${field.align}).`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { field: field.name, size: field.size, align: field.align },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(layoutFor(full).owners, fields, full, null),
        edges: [],
        description: `Struct size ${finalSize} with order [${order.map((i) => fields[i]?.name).join(", ")}].`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { answer: finalSize, order: order.map((i) => fields[i]?.name ?? "").join("") },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Padding depends on the offset where a field lands, so the order of fields changes the total size. The subset DP remembers the smallest offset reachable after placing each set of fields. Since a smaller offset can never lead to a worse final layout, one number per subset is enough.",
        invariants: [
            "dp[mask] is the minimum offset over all orders of exactly the fields in mask.",
            "Every placed field starts at a multiple of its own alignment.",
            "dp[mask] never exceeds dp[full] for any subset of the full struct.",
        ],
        correctness:
            "Consider an optimal order of the full set. Removing its last field leaves an order of a subset whose offset is at least dp[subset]. Replacing it with the optimal subset order cannot increase the final offset because alignUp is monotone. The transition therefore reaches the optimum, and induction over subsets proves dp[full] is minimal. Rounding to the maximum alignment is required by the struct ABI.",
        complexityRationale:
            "There are 2^n subsets and each tries at most n fields, giving O(2^n * n) time. The offset and predecessor arrays use O(2^n) space.",
        uses: [
            "Compiler and ABI struct layout optimization",
            "Reducing cache footprint of hot data records",
            "Teaching subset dynamic programming outside the usual TSP setting",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms, Chapter 15",
            "System V Application Binary Interface, data representation section",
        ],
        workedExample:
            "With fields u8, u64, u32, u8, and u16 in declaration order, padding pushes the size past 24 bytes. Placing the 8-byte field first and grouping the small fields yields 16 bytes, which the DP finds exactly.",
    },
    id: "struct-field-reordering-dp",
    name: "Struct Field Reordering",
    category: "dynamic-programming",
    complexity: { time: "O(2^n·n)", space: "O(2^n)" },
    defaultInput: {
        fields: [
            { name: "a", size: 1, align: 1 },
            { name: "b", size: 8, align: 8 },
            { name: "c", size: 4, align: 4 },
            { name: "d", size: 1, align: 1 },
            { name: "e", size: 2, align: 2 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[0] <- 0 and every other subset to infinity",
        "for each subset mask in increasing order, offset <- dp[mask]",
        "try placing each unused field i next",
        "start <- align up offset to alignment[i]; end <- start + size[i]",
        "dp[mask + i] <- min(dp[mask + i], end) and record the predecessor",
        "final size <- align up dp[full] to the maximum alignment",
        "answer <- final size with the field order traced back",
    ],
};

export default module;
