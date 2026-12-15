/**
 * histogram-diff.ts - Histogram Diff.
 *
 * A diff that recursively anchors on the longest common block, but breaks ties
 * by how often the block's tokens occur. Blocks made of rare tokens are the
 * most informative anchors, so preferring them avoids the long, boring matches
 * that a plain longest-common-substring split would pick in repetitive text.
 * Between anchors the remaining text is marked deleted or inserted.
 *
 *   Time:  O(n * m * min(n, m)) per region in the worst case
 *   Space: O(n + m) for the state plus the recursion stack
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type OpKind = "match" | "delete" | "insert";

interface Op {
    kind: OpKind;
    aStart: number;
    bStart: number;
    length: number;
}

interface Block {
    aStart: number;
    bStart: number;
    length: number;
    rarity: number;
}

function clampText(text: string, limit: number): string {
    return text.length > limit ? text.slice(0, limit) : text;
}

function charEntity(row: number, col: number, char: string, state: EntityState): VisualEntity {
    return {
        id: `char-${row}-${col}`,
        type: "character" as const,
        label: char,
        value: char,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function bestCommon(
    a: string[],
    b: string[],
    loA: number,
    hiA: number,
    loB: number,
    hiB: number,
): Block | null {
    const freqA = new Map<string, number>();
    const freqB = new Map<string, number>();
    for (let i = loA; i < hiA; i += 1) {
        const token = a[i] as string;
        freqA.set(token, (freqA.get(token) ?? 0) + 1);
    }
    for (let j = loB; j < hiB; j += 1) {
        const token = b[j] as string;
        freqB.set(token, (freqB.get(token) ?? 0) + 1);
    }

    let best: Block | null = null;
    for (let i = loA; i < hiA; i += 1) {
        for (let j = loB; j < hiB; j += 1) {
            let length = 0;
            let rarity = Number.POSITIVE_INFINITY;
            while (i + length < hiA && j + length < hiB && a[i + length] === b[j + length]) {
                const token = a[i + length] as string;
                rarity = Math.min(rarity, (freqA.get(token) ?? 0) + (freqB.get(token) ?? 0));
                length += 1;
            }
            if (length === 0) continue;
            const better =
                best === null ||
                rarity < best.rarity ||
                (rarity === best.rarity && length > best.length) ||
                (rarity === best.rarity && length === best.length && i < best.aStart);
            if (better) best = { aStart: i, bStart: j, length, rarity };
        }
    }
    return best;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: string; b?: string } | null) ?? {};
    const rawA = typeof task.a === "string" ? task.a : "the cat sat";
    const rawB = typeof task.b === "string" ? task.b : "the dog sat";
    const limit = 160;
    const a = clampText(rawA, limit).split("");
    const b = clampText(rawB, limit).split("");
    const truncated = rawA.length > limit || rawB.length > limit;

    const stateA: EntityState[] = a.map(() => "idle");
    const stateB: EntityState[] = b.map(() => "idle");
    const ops: Op[] = [];
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        a.forEach((char, index) => entities.push(charEntity(0, index, char, stateA[index] ?? "idle")));
        b.forEach((char, index) => entities.push(charEntity(1, index, char, stateB[index] ?? "idle")));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                a: a.join(""),
                b: b.join(""),
                matches: ops.filter((op) => op.kind === "match").reduce((sum, op) => sum + op.length, 0),
                deletes: ops.filter((op) => op.kind === "delete").reduce((sum, op) => sum + op.length, 0),
                inserts: ops.filter((op) => op.kind === "insert").reduce((sum, op) => sum + op.length, 0),
                ...meta,
            },
        };
    };

    const emit = function* (kind: OpKind, aStart: number, bStart: number, length: number): Generator<VisualFrame, void, unknown> {
        if (length <= 0) return;
        ops.push({ kind, aStart, bStart, length });
        for (let t = 0; t < length; t += 1) {
            if (kind === "match") {
                stateA[aStart + t] = "sorted";
                stateB[bStart + t] = "sorted";
            } else if (kind === "delete") {
                stateA[aStart + t] = "error";
            } else {
                stateB[bStart + t] = "highlight";
            }
        }
        const description =
            kind === "match"
                ? `Match A[${aStart}..${aStart + length}) with B[${bStart}..${bStart + length}): "${a.slice(aStart, aStart + length).join("")}".`
                : kind === "delete"
                  ? `Delete A[${aStart}..${aStart + length}): "${a.slice(aStart, aStart + length).join("")}".`
                  : `Insert B[${bStart}..${bStart + length}): "${b.slice(bStart, bStart + length).join("")}".`;
        yield frame(description, kind === "match" ? 4 : 3, { kind, aStart, bStart, length });
        step += 1;
    };

    const solve = function* (loA: number, hiA: number, loB: number, hiB: number, depth: number): Generator<VisualFrame, void, unknown> {
        if (loA >= hiA && loB >= hiB) return;
        if (depth > 300) {
            yield* emit("delete", loA, loB, hiA - loA);
            yield* emit("insert", loA, loB, hiB - loB);
            return;
        }
        if (loA >= hiA) {
            yield* emit("insert", loA, loB, hiB - loB);
            return;
        }
        if (loB >= hiB) {
            yield* emit("delete", loA, loB, hiA - loA);
            return;
        }

        yield frame(`Region A[${loA}..${hiA}) vs B[${loB}..${hiB}): count token occurrences.`, 1, { loA, hiA, loB, hiB });
        step += 1;

        const block = bestCommon(a, b, loA, hiA, loB, hiB);
        yield frame(
            block
                ? `Best anchor is A[${block.aStart}..${block.aStart + block.length}) = B[${block.bStart}..${block.bStart + block.length}) with rarity ${block.rarity}.`
                : `No common block remains in this region.`,
            2,
            { block: block ? { ...block } : null },
        );
        step += 1;

        if (!block) {
            yield* emit("delete", loA, loB, hiA - loA);
            yield* emit("insert", loA, loB, hiB - loB);
            return;
        }

        yield* solve(loA, block.aStart, loB, block.bStart, depth + 1);
        yield* emit("match", block.aStart, block.bStart, block.length);
        yield* solve(block.aStart + block.length, hiA, block.bStart + block.length, hiB, depth + 1);
    };

    yield frame("Compare the two texts and build an edit script.", 0, { truncated });
    step += 1;

    yield* solve(0, a.length, 0, b.length, 0);

    const script = ops.map((op) => ({ kind: op.kind, aStart: op.aStart, bStart: op.bStart, length: op.length }));
    yield frame(
        `Done: ${ops.filter((op) => op.kind === "match").length} matched block(s), ${ops.filter((op) => op.kind === "delete").length} deletion(s), ${ops.filter((op) => op.kind === "insert").length} insertion(s).`,
        5,
        { script, truncated },
    );
}

const module: AlgorithmModule = {
    id: "histogram-diff",
    name: "Histogram Diff",
    category: "string",
    complexity: { time: "O(n * m * min(n, m))", space: "O(n + m)" },
    defaultInput: { a: "the cat sat", b: "the dog sat" },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the full region A[0..n) and B[0..m)",
        "count how often each token occurs in the current region",
        "find the longest common block, preferring tokens that occur rarely",
        "if no block exists, mark the rest of A as deleted and B as inserted",
        "otherwise mark the block as matched and recurse on its left and right",
        "done: report the edit script and the matched blocks",
    ],
    education: {
        intuition:
            "Split-and-conquer diff anchors on a shared block, then diffs the pieces to its left and right. The histogram twist is the choice of anchor: among long common blocks, prefer the one built from tokens that appear rarely, because a rare match is far more likely to be a real correspondence than a repeated phrase.",
        invariants: [
            "Every character of A is consumed exactly once by a match or a delete.",
            "Every character of B is consumed exactly once by a match or an insert.",
            "Matched blocks are identical in A and B by construction.",
            "Each recursive call handles a strictly smaller region than its parent.",
        ],
        correctness:
            "When a common block is chosen, it is safe to match it: the left and right regions are independent subproblems, and every character outside the block is handled by recursion. When no common block exists, no character can be matched, so deleting all of A and inserting all of B is optimal for that region. Processing every region therefore produces a valid edit script that transforms A into B.",
        complexityRationale:
            "Finding the best block scans all start pairs and extends each match, which is O(n * m * min(n, m)) for a region. Regions shrink after each anchor, so the worst case is bounded by the initial region size times the recursion depth. The state arrays and stack need O(n + m) space.",
        uses: [
            "Version control diff output",
            "Reviewing document and source edits",
            "Computing a readable change script between texts",
        ],
        references: [
            "Hunt and McIlroy, An Algorithm for Differential File Comparison, Bell Laboratories, 1976",
            "Raymond, Understanding the histogram diff algorithm, 2009",
            "Myers, An O(ND) Difference Algorithm and Its Variations, Algorithmica, 1986",
        ],
        workedExample:
            "Comparing \"the cat sat\" with \"the dog sat\", the rarest shared block is \"the \", then \" sat\". Between them A has \"cat\" and B has \"dog\", so the script is match \"the \", delete \"cat\", insert \"dog\", match \" sat\".",
    },
};

export default module;
