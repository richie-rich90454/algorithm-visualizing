/**
 * rainbow-table.ts – Rainbow Table
 *
 * A rainbow table trades space for time when inverting a one-way function. It
 * stores only the first and last value of many chains; inside a chain the hash
 * alternates with a position-specific reduction, so a lookup must recompute a
 * suffix for each possible position and then replay the matching chain. The
 * toy hash and reductions here are for teaching, not for security.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Build:   O(chains * length)
 *   Lookup:  O(length^2) worst case
 *   Space:   O(chains)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each row is one chain of plaintext values.
 *   - The table row stores endpoint -> start pairs.
 *   - The lookup row shows the suffix recomputed for one position.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every stored endpoint is the last value of its chain.
 *   - A lookup succeeds only when a replayed chain contains the target.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

const SPACE = 1000;
const LENGTH = 4;

/** Toy one-way hash over the plaintext space. */
function hash(value: number): number {
    return (value * 61 + 7) % SPACE;
}

/** Position-specific reduction from a hash back into the plaintext space. */
function reduce(position: number, value: number): number {
    return (value + 13 * position + 3) % SPACE;
}

/** The Rainbow Table generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { starts?: number[]; target?: number } | null) ?? {};
    const starts = Array.isArray(task.starts) ? task.starts : [42, 17, 88, 5];
    const target = typeof task.target === "number" ? task.target : 915;

    const chains: number[][] = [];
    const table = new Map<number, number>();
    const lookupRow: number[] = [];
    let step = 0;

    const build = (message: string, line: number, hot: Set<string>): VisualFrame => {
        const entities: VisualEntity[] = [];
        chains.forEach((chain, row) => {
            chain.forEach((value, col) => {
                const id = `${row}-${col}`;
                entities.push({
                    id,
                    type: "cell" as const,
                    label: String(value),
                    value,
                    state: hot.has(id) ? "comparing" : col === chain.length - 1 ? "pivot" : "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, kind: "chain" },
                });
            });
        });
        const tableRow = starts.length;
        chains.forEach((chain, index) => {
            const end = chain[LENGTH] ?? chain[chain.length - 1] ?? 0;
            entities.push({
                id: `${tableRow}-${index}`,
                type: "cell" as const,
                label: `${end}->${chain[0] ?? 0}`,
                value: end,
                state: hot.has(`${tableRow}-${index}`) ? "comparing" : "pivot",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: tableRow, col: index, kind: "table" },
            });
        });
        lookupRow.forEach((value, col) => {
            const id = `lookup-${col}`;
            entities.push({
                id,
                type: "cell" as const,
                label: String(value),
                value,
                state: hot.has(id) ? "comparing" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: tableRow + 1, col, kind: "lookup" },
            });
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description: message,
            codeLineNumber: line,
            layout: "grid",
            meta: { chains: chains.length, tableEntries: table.size },
        };
    };

    yield build("Empty rainbow table: no chains and no endpoints.", 0, new Set());
    step += 1;

    for (let index = 0; index < starts.length; index += 1) {
        const start = starts[index] ?? 0;
        const chain = [start];
        chains.push(chain);
        yield build(`Start chain ${index} at plaintext ${start}.`, 1, new Set([`${index}-0`]));
        step += 1;
        for (let position = 0; position < LENGTH; position += 1) {
            const current = chain[chain.length - 1] ?? 0;
            const hashed = hash(current);
            yield build(`Hash ${current} to ${hashed}.`, 1, new Set([`${index}-${position}`]));
            step += 1;
            const reduced = reduce(position, hashed);
            chain.push(reduced);
            yield build(`Reduce with rule R${position} to ${reduced}.`, 2, new Set([`${index}-${position + 1}`]));
            step += 1;
        }
        const end = chain[LENGTH] ?? 0;
        table.set(end, index);
        yield build(`Store endpoint ${end} with start ${start}.`, 3, new Set([`${starts.length}-${index}`]));
        step += 1;
    }

    let recovered: number | null = null;
    for (let position = LENGTH - 1; position >= 0; position -= 1) {
        if (position < LENGTH - 1) {
            yield build(`Step one position earlier to ${position} and recompute the suffix.`, 5, new Set());
            step += 1;
        }
        lookupRow.length = 0;
        let value = target;
        lookupRow.push(value);
        for (let j = position; j < LENGTH; j += 1) {
            const hashed = hash(value);
            value = reduce(j, hashed);
            lookupRow.push(value);
            yield build(
                `Hash ${lookupRow[lookupRow.length - 2]} and reduce with R${j} to ${value}.`,
                4,
                new Set([`lookup-${lookupRow.length - 1}`]),
            );
            step += 1;
        }
        const chainIndex = table.get(value);
        if (chainIndex !== undefined) {
            const chain = chains[chainIndex] ?? [];
            const at = chain.indexOf(target);
            yield build(`Endpoint ${value} matches chain ${chainIndex}; replay it from its start.`, 6, new Set());
            step += 1;
            if (at >= 0) {
                recovered = target;
            }
            break;
        }
    }

    const frame = build(
        recovered === null
            ? `Done: ${target} is not in the table, so the lookup misses.`
            : `Done: the chain replay recovered plaintext ${recovered}.`,
        7,
        new Set(),
    );
    frame.meta.target = target;
    frame.meta.matched = recovered;
    yield frame;
}

/** The Rainbow Table module, registered with the engine. */
const module: AlgorithmModule = {
    id: "rainbow-table",
    name: "Rainbow Table",
    category: "cryptography-security",
    complexity: { time: "O(length^2) lookup", space: "O(chains)" },
    defaultInput: { starts: [42, 17, 88, 5], target: 915 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize an empty table from chain endpoints to starts",
        "pick a starting plaintext and hash it",
        "reduce the hash with the reduction rule for this position",
        "store the chain endpoint together with its start",
        "look up: hash and reduce the target for the last position",
        "step one position earlier and recompute the suffix",
        "on an endpoint match, replay that chain to find the plaintext",
        "done: report the recovered plaintext or a miss",
    ],
    education: {
        intuition:
            "A rainbow table precomputes many chains of alternating hash and reduction. Only each chain's start and end are stored, which saves enormous space. To invert a target, imagine it sits at each possible chain position, recompute the suffix from there, and check whether the resulting endpoint is stored. A hit tells you which chain to replay.",
        invariants: [
            "Every chain value after the first is the reduction of the previous hash.",
            "The table maps an endpoint to exactly the chain that produced it.",
            "A reported plaintext is verified by replaying its chain.",
        ],
        correctness:
            "If the target appears at position i of some chain, then hashing and reducing it with rules i through length-1 reproduces that chain's endpoint, so the table lookup finds the right chain. Replaying the chain from its stored start and comparing each value to the target rules out collisions at the endpoint, so a reported plaintext is genuinely in the chain.",
        complexityRationale:
            "Building each chain costs one hash and one reduction per position, O(chains * length). A lookup tries every starting position and recomputes a suffix of length at most O(length) for each, O(length^2), then replays one chain. Only one start and end per chain are stored, O(chains) space.",
        uses: [
            "Teaching the time-memory trade-off behind password cracking",
            "Understanding why salted password hashes defeat precomputation",
            "Studying space-time trade-offs in one-way function inversion",
        ],
        references: [
            "M. Hellman, \"A Cryptanalytic Time-Memory Trade-Off\", IEEE Transactions on Information Theory 1980",
            "P. Oechslin, \"Making a Faster Cryptanalytic Time-Memory Trade-Off\", CRYPTO 2003",
        ],
        workedExample:
            "Chain 42 hashes and reduces to 572, 915, 851, 960, so the table stores 960 -> 42. Looking up 915: from position 3 the suffix gives 851 (miss); from position 2 it gives 960 (hit). Replaying 42, 572, 915 finds the target at position 2.",
    },
};

export default module;
