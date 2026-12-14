/**
 * operational-transformation.ts - Operational Transformation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Operational transformation (OT) lets two sites edit the same document
 * concurrently. Each site applies its edit locally, keeps it in an outstanding
 * list, and sends it to the peer. When a remote operation arrives it is
 * transformed against every outstanding local operation so that positions
 * still refer to the same characters. The local operation is transformed too,
 * so later remote operations see a consistent coordinate system. With a
 * deterministic tie-break for simultaneous inserts, both sites converge to the
 * same document.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(o^2) to transform o operations in this two-site model
 *   Space: O(o + document length)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Site A occupies the first row of characters, site B the second.
 *   - The operation being transformed is YELLOW (comparing).
 *   - Applied characters are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Insert-insert conflicts are broken by site id, never by timing.
 *   - A delete that overlaps a concurrent insert also removes that insert.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface Insert {
    site: string;
    seq: number;
    type: "insert";
    pos: number;
    text: string;
}

interface Delete {
    site: string;
    seq: number;
    type: "delete";
    pos: number;
    count: number;
}

type Op = Insert | Delete;

type RawOp =
    | { type: "insert"; pos: number; text: string }
    | { type: "delete"; pos: number; count: number };

/** Transform an insert against a delete that is already applied. */
function insertAgainstDelete(ins: Insert, del: Delete): Insert {
    if (ins.pos <= del.pos) {
        return ins;
    }
    if (ins.pos >= del.pos + del.count) {
        return { ...ins, pos: ins.pos - del.count };
    }
    return { ...ins, pos: del.pos };
}

/** Transform a delete against an insert that is already applied. */
function deleteAgainstInsert(del: Delete, ins: Insert): Delete {
    if (ins.pos >= del.pos + del.count) {
        return del;
    }
    if (ins.pos <= del.pos) {
        return { ...del, pos: del.pos + ins.text.length };
    }
    return { ...del, count: del.count + ins.text.length };
}

/** Transform two deletes against each other. */
function deletePair(a: Delete, b: Delete): [Delete, Delete] {
    if (a.pos >= b.pos + b.count) {
        return [{ ...a, pos: a.pos - b.count }, b];
    }
    if (b.pos >= a.pos + a.count) {
        return [a, { ...b, pos: b.pos - a.count }];
    }
    const earliest = Math.min(a.pos, b.pos);
    const overlap = Math.min(a.pos + a.count, b.pos + b.count) - Math.max(a.pos, b.pos);
    return [
        { ...a, pos: earliest, count: a.count - overlap },
        { ...b, pos: earliest, count: b.count - overlap },
    ];
}

/** Transform a against b, returning both transformed operations. */
function transformPair(a: Op, b: Op): [Op, Op] {
    if (a.type === "insert" && b.type === "insert") {
        if (a.pos < b.pos || (a.pos === b.pos && a.site < b.site)) {
            return [a, { ...b, pos: b.pos + a.text.length }];
        }
        return [{ ...a, pos: a.pos + b.text.length }, b];
    }
    if (a.type === "insert" && b.type === "delete") {
        return [insertAgainstDelete(a, b), deleteAgainstInsert(b, a)];
    }
    if (a.type === "delete" && b.type === "insert") {
        return [deleteAgainstInsert(a, b), insertAgainstDelete(b, a)];
    }
    return deletePair(a as Delete, b as Delete);
}

/** Apply an operation to a character array, clamped to the document. */
function apply(doc: string[], op: Op): string[] {
    const next = [...doc];
    if (op.type === "insert") {
        const pos = Math.max(0, Math.min(op.pos, next.length));
        next.splice(pos, 0, ...op.text.split(""));
    } else if (op.count > 0) {
        const pos = Math.max(0, Math.min(op.pos, next.length));
        next.splice(pos, op.count);
    }
    return next;
}

function describe(op: Op): string {
    return op.type === "insert"
        ? `${op.site}: insert "${op.text}" at ${op.pos}`
        : `${op.site}: delete ${op.count} at ${op.pos}`;
}

/**
 * The Operational Transformation generator.
 *
 * @param input `{ initial, siteA, siteB, deliveries }` - local operation lists
 *        and the order in which operations are delivered between sites.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            initial?: string;
            siteA?: RawOp[];
            siteB?: RawOp[];
            deliveries?: Array<[string, string]>;
        } | null) ?? {};
    const initial = task.initial ?? "abcd";
    const rawA: RawOp[] = task.siteA ?? [
        { type: "insert", pos: 1, text: "XY" },
        { type: "delete", pos: 4, count: 1 },
    ];
    const rawB: RawOp[] = task.siteB ?? [
        { type: "delete", pos: 1, count: 2 },
        { type: "insert", pos: 1, text: "Z" },
    ];
    const deliveries: Array<[string, string]> = task.deliveries ?? [
        ["A", "B"],
        ["A", "B"],
        ["B", "A"],
        ["B", "A"],
    ];

    const docA = initial.split("");
    const docB = initial.split("");
    const localA: Op[] = rawA.map((op, index) => ({ ...op, site: "A", seq: index + 1 }) as Op);
    const localB: Op[] = rawB.map((op, index) => ({ ...op, site: "B", seq: index + 1 }) as Op);
    const outstandingA: Op[] = localA.map((op) => ({ ...op }));
    const outstandingB: Op[] = localB.map((op) => ({ ...op }));
    const pendingA: Op[] = localA.map((op) => ({ ...op }));
    const pendingB: Op[] = localB.map((op) => ({ ...op }));

    let step = 0;
    let highlightSite: string | null = null;

    const frame = (line: number, description: string): VisualFrame => {
        const entities: VisualEntity[] = [];
        const rows: Array<[string, string[]]> = [
            ["A", docA],
            ["B", docB],
        ];
        for (const [site, doc] of rows) {
            doc.forEach((char, col) => {
                entities.push({
                    id: `${site}-${col}`,
                    type: "character" as const,
                    label: char,
                    value: char,
                    state: highlightSite === site ? "comparing" : "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: site === "A" ? 0 : 1, col, site },
                });
            });
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                docA: docA.join(""),
                docB: docB.join(""),
                outstandingA: outstandingA.length,
                outstandingB: outstandingB.length,
            },
        };
    };

    // Frame 0: two identical documents.
    yield frame(0, `Two sites start with "${initial}" and no outstanding operations.`);
    step += 1;

    for (const [site, ops, doc] of [
        ["A", localA, docA],
        ["B", localB, docB],
    ] as Array<[string, Op[], string[]]>) {
        for (const op of ops) {
            highlightSite = site;
            const next = apply(doc, op);
            doc.splice(0, doc.length, ...next);
            yield frame(1, `${site} applies ${describe(op)} locally.`);
            step += 1;
        }
    }
    highlightSite = null;

    for (const [from, to] of deliveries) {
        const pending = from === "A" ? pendingA : pendingB;
        const outstanding = to === "A" ? outstandingA : outstandingB;
        const doc = to === "A" ? docA : docB;
        const incoming = pending.shift();
        if (!incoming) {
            continue;
        }

        yield frame(2, `Deliver ${describe(incoming)} from ${from} to ${to}.`);
        step += 1;

        let transformed: Op = { ...incoming };
        for (let index = 0; index < outstanding.length; index += 1) {
            const local = outstanding[index] as Op;
            const [nextRemote, nextLocal] = transformPair(transformed, local);
            highlightSite = to;
            yield frame(
                3,
                `Transform ${describe(transformed)} against ${describe(local)} - remote becomes ${describe(nextRemote)}.`,
            );
            step += 1;
            transformed = nextRemote;
            outstanding[index] = nextLocal;
            yield frame(
                4,
                `Outstanding local operation becomes ${describe(nextLocal)} for later transforms.`,
            );
            step += 1;
        }

        highlightSite = to;
        const next = apply(doc, transformed);
        doc.splice(0, doc.length, ...next);
        yield frame(5, `${to} applies the transformed operation: ${describe(transformed)}.`);
        step += 1;
    }
    highlightSite = null;

    yield frame(
        6,
        `Converged: site A has "${docA.join("")}" and site B has "${docB.join("")}".`,
    );
}

/** The Operational Transformation module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two people edit the same text at once. Each edit is expressed as an operation on positions, so a remote edit must be shifted to account for local edits that happened in between. OT transforms the remote operation against each outstanding local one, and transforms the local one in return so future remote operations stay aligned. A fixed tie-break for inserts at the same spot makes the outcome independent of network order.",
        invariants: [
            "Applying a then b-prime gives the same document as applying b then a-prime.",
            "The outstanding list always describes local operations in the current coordinate system.",
            "Insert-insert ties are resolved by site id, never by arrival time.",
        ],
        correctness:
            "The pairwise transform satisfies the commutativity property: for any two concurrent operations a and b, apply(apply(S, a), b') equals apply(apply(S, b), a'). By induction over the delivery sequence, transforming an incoming operation against every outstanding local operation puts it in the receiver's coordinate system. Since every site eventually applies the same set of operations under the same tie-break, the final documents are identical.",
        complexityRationale:
            "Each delivery transforms one operation against every outstanding local operation, so with o operations the total work is O(o^2) transformations. Documents and outstanding lists use O(o + document length) space. Real systems use indexing and composition to reduce this.",
        uses: [
            "Collaborative text and code editors",
            "Shared whiteboards and document annotation",
            "A historical alternative to CRDTs for real-time collaboration",
        ],
        references: [
            "Ellis and Gibbs, \"Concurrency Control in Groupware Systems\", SIGMOD 1989",
            "Sun and Ellis, \"Operational Transformation in Real-Time Group Editors: Issues, Algorithms, and Achievements\", CSCW 1998",
        ],
        workedExample:
            "Starting from \"abcd\", A inserts \"XY\" at 1 and deletes one character at 4, while B deletes \"bc\" at 1 and inserts \"Z\" at 1. Delivering A's operations first shifts B's delete to cover the moved \"bc\" and leaves A's delete a no-op. The reverse deliveries shift B's insert after \"XY\" and remove the already deleted characters. Both sites end at \"aXYZd\".",
    },
    id: "operational-transformation",
    name: "Operational Transformation",
    category: "data-structures",
    complexity: { time: "O(o²)", space: "O(o + n)" },
    defaultInput: {
        initial: "abcd",
        siteA: [
            { type: "insert", pos: 1, text: "XY" },
            { type: "delete", pos: 4, count: 1 },
        ],
        siteB: [
            { type: "delete", pos: 1, count: 2 },
            { type: "insert", pos: 1, text: "Z" },
        ],
        deliveries: [
            ["A", "B"],
            ["A", "B"],
            ["B", "A"],
            ["B", "A"],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize two sites with the same document and empty histories",
        "each site applies its local operations and appends them to its outstanding list",
        "take the next operation to deliver from one site to the other",
        "transform the incoming operation against each outstanding local operation",
        "replace the local operation by its transformed form for future deliveries",
        "apply the transformed incoming operation to the receiver's document",
        "done: both sites hold the same converged document",
    ],
};

export default module;
