/**
 * shadow-paging.ts - Shadow Paging Recovery
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Shadow paging makes database updates crash-safe without a write-ahead log.
 * The committed page table points at the durable root. A transaction copies
 * that root, writes new versions of pages into free slots, and builds a shadow
 * table beside the original. Commit is one atomic pointer switch to the shadow
 * root; the old pages are then released. A crash or abort before the switch
 * simply discards the shadow pages, so recovery is "use the last committed
 * root". The cost is fragmentation and copying whole pages.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(w) per transaction for w page writes   Space: O(pages)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per physical page, labeled with its id and value.
 *   - Committed pages are green, shadow pages cyan, free pages gray.
 *   - Root tables and recovered values appear in the frame metadata.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface ShadowOp {
    type: "begin" | "write" | "commit" | "abort";
    page?: number;
    value?: string;
}

export interface ShadowConfig {
    logicalPages?: number;
    physicalPages?: number;
}

export interface PageView {
    id: number;
    value: string;
    kind: "committed" | "shadow" | "free";
}

export interface ShadowStep {
    opIndex: number;
    phase: "idle" | "begin" | "allocate" | "write" | "commit" | "release" | "abort";
    committedRoot: number[];
    currentRoot: number[] | null;
    pages: PageView[];
    durable: string[];
    pending: string[] | null;
}

/** Replay a sequence of shadow-paging operations and record every state. */
export function simulateShadowPaging(ops: ShadowOp[], config: ShadowConfig = {}): ShadowStep[] {
    const logical = Math.max(1, Math.trunc(config.logicalPages ?? 3));
    const physical = Math.max(logical, Math.trunc(config.physicalPages ?? 6));
    const pages: PageView[] = Array.from({ length: physical }, (_, id) => ({
        id,
        value: `v${id}`,
        kind: id < logical ? "committed" : "free",
    }));
    let committedRoot: number[] = Array.from({ length: logical }, (_, i) => i);
    let currentRoot: number[] | null = null;
    const shadow = new Map<number, number>();
    const steps: ShadowStep[] = [];

    const durable = (): string[] => committedRoot.map((q) => pages[q]?.value ?? "");
    const pending = (): string[] | null =>
        currentRoot ? currentRoot.map((q) => pages[q]?.value ?? "") : null;
    const record = (opIndex: number, phase: ShadowStep["phase"]): void => {
        steps.push({
            opIndex,
            phase,
            committedRoot: [...committedRoot],
            currentRoot: currentRoot ? [...currentRoot] : null,
            pages: pages.map((page) => ({ ...page })),
            durable: durable(),
            pending: pending(),
        });
    };
    const referenced = (): Set<number> => new Set([...committedRoot, ...(currentRoot ?? [])]);

    ops.forEach((op, opIndex) => {
        if (op.type === "begin") {
            currentRoot = [...committedRoot];
            shadow.clear();
            record(opIndex, "begin");
            return;
        }
        if (op.type === "write") {
            if (!currentRoot) {
                currentRoot = [...committedRoot];
                shadow.clear();
            }
            const page = Math.min(logical - 1, Math.max(0, Math.trunc(op.page ?? 0)));
            let target = shadow.get(page);
            if (target === undefined) {
                const used = referenced();
                const free = pages.find((candidate) => !used.has(candidate.id));
                if (!free) {
                    shadow.forEach((physicalId) => {
                        const page = pages[physicalId];
                        if (page) page.kind = "free";
                    });
                    currentRoot = null;
                    shadow.clear();
                    record(opIndex, "abort");
                    return;
                }
                target = free.id;
                shadow.set(page, target);
                pages[target] = {
                    id: target,
                    value: pages[committedRoot[page] ?? 0]?.value ?? "",
                    kind: "shadow",
                };
                currentRoot[page] = target;
                record(opIndex, "allocate");
            }
            const shadowPage = pages[target];
            if (shadowPage) shadowPage.value = op.value ?? "";
            record(opIndex, "write");
            return;
        }
        if (op.type === "commit") {
            if (!currentRoot) return;
            committedRoot = [...currentRoot];
            currentRoot = null;
            shadow.clear();
            const used = new Set(committedRoot);
            pages.forEach((page) => {
                page.kind = used.has(page.id) ? "committed" : "free";
            });
            record(opIndex, "commit");
            record(opIndex, "release");
            return;
        }
        if (op.type === "abort") {
            if (!currentRoot) return;
            shadow.forEach((physicalId) => {
                const page = pages[physicalId];
                if (page) page.kind = "free";
            });
            currentRoot = null;
            shadow.clear();
            record(opIndex, "abort");
        }
    });

    return steps;
}

const PHASE_LINE: Record<ShadowStep["phase"], number> = {
    idle: 0,
    begin: 1,
    allocate: 2,
    write: 3,
    commit: 4,
    release: 5,
    abort: 6,
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { ops?: ShadowOp[]; logicalPages?: number; physicalPages?: number } | null) ?? {};
    const ops: ShadowOp[] =
        Array.isArray(task.ops) && task.ops.length > 0
            ? task.ops
            : [
                  { type: "begin" },
                  { type: "write", page: 0, value: "A" },
                  { type: "write", page: 1, value: "B" },
                  { type: "commit" },
                  { type: "begin" },
                  { type: "write", page: 0, value: "Z" },
                  { type: "abort" },
                  { type: "begin" },
                  { type: "write", page: 2, value: "C" },
                  { type: "write", page: 0, value: "D" },
                  { type: "commit" },
              ];
    const steps = simulateShadowPaging(ops, {
        logicalPages: task.logicalPages,
        physicalPages: task.physicalPages,
    });
    const physical = steps[0]?.pages.length ?? Math.max(3, task.physicalPages ?? 6);

    const entities = (step: ShadowStep | null): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let id = 0; id < physical; id += 1) {
            const page = step?.pages[id];
            const kind = page?.kind ?? "free";
            const state: EntityState =
                kind === "committed" ? "sorted" : kind === "shadow" ? "active" : "idle";
            out.push({
                id: `page-${id}`,
                type: "cell",
                label: `${id}:${page?.value ?? ""}`,
                value: page?.value ?? "",
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: id, kind },
            });
        }
        return out;
    };

    let frameStep = 0;
    const push = (
        codeLineNumber: number,
        description: string,
        step: ShadowStep | null,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: frameStep,
            entities: entities(step),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows: 1,
                cols: physical,
                phase: step?.phase ?? "idle",
                committedRoot: step?.committedRoot ?? [],
                currentRoot: step?.currentRoot ?? [],
                durable: (step?.durable ?? []).join(","),
                pending: (step?.pending ?? []).join(","),
                physicalPages: physical,
            },
        };
        frameStep += 1;
        return frame;
    };

    yield push(0, "The committed page table points at the last durable root.", steps[0] ?? null);
    for (const step of steps) {
        const description =
            step.phase === "begin"
                ? `Transaction begins by copying the committed root ${step.committedRoot.join(",")}.`
                : step.phase === "allocate"
                  ? "A write allocates a free page and copies the old page content into it."
                  : step.phase === "write"
                    ? `The shadow page is updated; pending values are ${(step.pending ?? []).join(",")}.`
                    : step.phase === "commit"
                      ? `Commit atomically switches the root to ${step.committedRoot.join(",")}.`
                      : step.phase === "release"
                        ? "Pages the old root no longer references are released."
                        : "The transaction aborts and its shadow pages are discarded; the committed root is untouched.";
        yield push(PHASE_LINE[step.phase], description, step);
    }
    const final = steps[steps.length - 1] ?? null;
    yield push(
        7,
        `Done: recovery yields the durable values ${(final?.durable ?? []).join(",")}.`,
        final,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of overwriting a page in place, write the new version somewhere else and keep the old version intact until the change is all-or-nothing. A single root pointer decides which version is live. Flipping that pointer is the commit, and it either happened or it did not, so a crash cannot leave a half-applied transaction.",
        invariants: [
            "The committed root never references a shadow page.",
            "An active transaction's root and the committed root are disjoint except where no page has been rewritten.",
            "Every physical page is either referenced by a root or free.",
            "Abort restores the committed root exactly.",
        ],
        correctness:
            "Before commit, all new content lives in shadow pages reachable only from the uncommitted root, so the committed root still describes a consistent old state. The commit pointer switch is atomic with respect to crashes: afterwards the new root is durable, before it the old root is. Releasing old pages only after the switch preserves the old state until it is no longer needed. Therefore recovery from any crash returns the last committed state, and an abort is indistinguishable from never having started.",
        complexityRationale:
            "Each write copies one page and updates one table entry, so a transaction costs time proportional to its writes. The physical page pool and the two root tables take space proportional to the database size, and copying pages rather than updating in place is the price of avoiding a log.",
        uses: [
            "Embedded databases that need simple atomic commits",
            "Copy-on-write file systems and versioned stores",
            "Teaching the alternative to write-ahead logging",
        ],
        references: [
            "Gray and Reuter, Transaction Processing: Concepts and Techniques, 1992",
            "Silberschatz, Korth and Sudarshan, Database System Concepts, chapter on recovery",
        ],
        workedExample:
            "With three logical pages and six physical pages, a transaction rewrites page zero into physical page three and page one into page four. Commit switches the root to [3,4,2]; pages zero and one become free. A later transaction that writes page zero into a shadow page and then aborts leaves the durable values at [D,B,C] unchanged.",
    },
    id: "shadow-paging",
    name: "Shadow Paging Recovery",
    category: "production-systems",
    complexity: { time: "O(w)", space: "O(pages)" },
    defaultInput: { logicalPages: 3, physicalPages: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "the committed page table points at the last durable root",
        "begin a transaction by copying the root pointer",
        "for a write, allocate a free page and copy the old content",
        "apply the write to the shadow page and update the shadow table",
        "on commit, atomically switch the root to the shadow table",
        "then release the pages the old root no longer references",
        "on abort or crash, discard the shadow pages and keep the old root",
        "done: the recovered state is the last committed root",
    ],
};

export default module;
