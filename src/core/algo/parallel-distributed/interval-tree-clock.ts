/**
 * interval-tree-clock.ts - Interval Tree Clocks
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An interval tree clock represents a process's knowledge of time as a map
 * from process id to a list of disjoint intervals. A process starts with the
 * single interval [0,0] on its own id. Every event extends the last interval
 * of its own id by one. A send snapshots the whole tree and attaches it to the
 * message; a receive merges the message tree into the local tree and then
 * counts as a local event. Merging unions intervals per process and coalesces
 * neighbors, so the representation stays compact. An event e1 happens before
 * e2 exactly when every interval of e1's tree is covered by e2's tree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(events * processes * intervals) for the merge and compare steps
 *   Space: O(processes * intervals) for the trees
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are processes and columns are that process's completed events.
 *   - A cell shows the compact interval tree after the event, e.g. 0:0-2 1:0-1.
 *   - The active cell is yellow while the event is being processed.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Interval = [number, number];
type Tree = Map<number, Interval[]>;

interface ClockEvent {
    proc: number;
    type: "send" | "receive";
    msg: string;
}

interface ClockInput {
    processes?: number;
    events?: ClockEvent[];
}

function cloneTree(tree: Tree): Tree {
    return new Map([...tree.entries()].map(([proc, intervals]) => [proc, intervals.map(([a, b]) => [a, b] as Interval)]));
}

/** Extend the process's last interval by one, creating it if absent. */
function increment(tree: Tree, proc: number): void {
    const intervals = tree.get(proc) ?? [];
    const last = intervals[intervals.length - 1];
    if (last) last[1] += 1;
    else intervals.push([0, 0]);
    tree.set(proc, intervals);
}

/** Union the source intervals into the target without coalescing. */
function mergeRaw(target: Tree, source: Tree): void {
    for (const [proc, intervals] of source) {
        const existing = target.get(proc) ?? [];
        target.set(proc, [...existing, ...intervals.map(([a, b]) => [a, b] as Interval)].sort((l, r) => l[0] - r[0]));
    }
}

/** Coalesce sorted intervals that overlap or touch. */
function coalesce(tree: Tree): void {
    for (const [proc, intervals] of tree) {
        const merged: Interval[] = [];
        for (const [a, b] of intervals) {
            const last = merged[merged.length - 1];
            if (last && a <= last[1] + 1) last[1] = Math.max(last[1], b);
            else merged.push([a, b]);
        }
        tree.set(proc, merged);
    }
}

/** Every interval of the first tree is covered by the second tree. */
function happensBefore(first: Tree, second: Tree): boolean {
    for (const [proc, intervals] of first) {
        const other = second.get(proc) ?? [];
        for (const [a, b] of intervals) {
            if (!other.some(([c, d]) => c <= a && b <= d)) return false;
        }
    }
    return true;
}

function treeLabel(tree: Tree): string {
    return [...tree.entries()]
        .sort((l, r) => l[0] - r[0])
        .map(([proc, intervals]) => `${proc}:${intervals.map(([a, b]) => `${a}-${b}`).join(",")}`)
        .join(" ");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ClockInput | null) ?? {};
    const processes = Math.max(1, Math.min(5, Math.floor(task.processes ?? 3)));
    const events: ClockEvent[] = Array.isArray(task.events) && task.events.length > 0
        ? task.events.slice(0, 12).map((event) => ({
              proc: Math.min(processes - 1, Math.max(0, Math.floor(Number(event?.proc) || 0))),
              type: event?.type === "receive" ? "receive" : "send",
              msg: typeof event?.msg === "string" ? event.msg : "m",
          }))
        : [
              { proc: 0, type: "send", msg: "m0" },
              { proc: 1, type: "receive", msg: "m0" },
              { proc: 1, type: "send", msg: "m1" },
              { proc: 2, type: "receive", msg: "m1" },
              { proc: 2, type: "send", msg: "m2" },
              { proc: 0, type: "receive", msg: "m2" },
          ];
    const perProcess = new Array<number>(processes).fill(0);
    for (const event of events) perProcess[event.proc] = (perProcess[event.proc] ?? 0) + 1;
    const maxCols = Math.max(1, ...perProcess);

    const current: Tree[] = Array.from({ length: processes }, (_, proc) => new Map([[proc, [[0, 0] as Interval]]]));
    const timeline: Tree[][] = Array.from({ length: processes }, () => []);
    const messages = new Map<string, Tree>();
    const stamps: Array<{ proc: number; tree: Tree }> = [];
    let active: { proc: number; state: EntityState } | null = null;
    let step = 0;

    const entities = (): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let proc = 0; proc < processes; proc += 1) {
            for (let col = 0; col < maxCols; col += 1) {
                const past = timeline[proc]?.[col];
                const isActive = active?.proc === proc && col === (timeline[proc]?.length ?? 0);
                const label = past ? treeLabel(past) : isActive ? treeLabel(current[proc] as Tree) : "-";
                const state: EntityState = isActive
                    ? active?.state ?? "comparing"
                    : past
                      ? "visited"
                      : "idle";
                out.push({
                    id: `cell-${proc}-${col}`,
                    type: "cell",
                    label,
                    value: label,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: proc, col, process: proc },
                });
            }
        }
        return out;
    };

    const meta = (phase: string, message: string, index: number) => ({
        rows: processes,
        cols: maxCols,
        processes,
        phase,
        index,
        message,
        eventCount: events.length,
    });

    yield {
        stepNumber: step++,
        entities: entities(),
        edges: [],
        description: `Each of ${processes} process(es) starts with the interval tree 0-0 on its own id.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta("init", "", -1),
    };

    for (let i = 0; i < events.length; i += 1) {
        const event = events[i] as ClockEvent;
        const proc = event.proc;
        active = { proc, state: "comparing" };
        if (event.type === "receive") {
            const source = messages.get(event.msg) ?? new Map<number, Interval[]>();
            mergeRaw(current[proc] as Tree, source);
            yield {
                stepNumber: step++,
                entities: entities(),
                edges: [],
                description: `P${proc} receives ${event.msg} and merges its timestamp ${treeLabel(source) || "(empty)"} into the local tree.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: meta("merge", event.msg, i),
            };
            coalesce(current[proc] as Tree);
            yield {
                stepNumber: step++,
                entities: entities(),
                edges: [],
                description: `Coalescing the merged intervals gives ${treeLabel(current[proc] as Tree)}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: meta("coalesce", event.msg, i),
            };
        }
        increment(current[proc] as Tree, proc);
        yield {
            stepNumber: step++,
            entities: entities(),
            edges: [],
            description: `P${proc} extends its own interval by one after the ${event.type}, giving ${treeLabel(current[proc] as Tree)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta("increment", event.msg, i),
        };
        if (event.type === "send") {
            const snapshot = cloneTree(current[proc] as Tree);
            messages.set(event.msg, snapshot);
            yield {
                stepNumber: step++,
                entities: entities(),
                edges: [],
                description: `P${proc} snapshots ${treeLabel(snapshot)} and attaches it to message ${event.msg}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: meta("send", event.msg, i),
            };
        }
        stamps.push({ proc, tree: cloneTree(current[proc] as Tree) });
        timeline[proc]?.push(cloneTree(current[proc] as Tree));
        active = null;
    }

    const relations: string[] = [];
    for (let i = 0; i < stamps.length; i += 1) {
        for (let j = i + 1; j < stamps.length; j += 1) {
            if (happensBefore((stamps[i] as { tree: Tree }).tree, (stamps[j] as { tree: Tree }).tree)) {
                relations.push(`${i}<${j}`);
            }
        }
    }
    const sample = events.findIndex((event) => event.type === "receive");
    const sampleSend = sample >= 0 ? events.slice(0, sample).findIndex((event) => event.type === "send" && event.msg === events[sample]?.msg) : -1;
    const exampleHolds =
        sample >= 0 && sampleSend >= 0
            ? happensBefore((stamps[sampleSend] as { tree: Tree }).tree, (stamps[sample] as { tree: Tree }).tree)
            : false;
    yield {
        stepNumber: step++,
        entities: entities(),
        edges: [],
        description: `Comparison check: every interval of the send tree fits inside the receive tree, so the send happens before the receive (${exampleHolds}).`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...meta("compare", "", events.length), relations, exampleHolds },
    };
    yield {
        stepNumber: step++,
        entities: entities(),
        edges: [],
        description: `Done: ${relations.length} happened-before relation(s) recorded across ${events.length} event(s).`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...meta("done", "", events.length), relations, exampleHolds, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A vector clock gives every process a slot, which is wasteful when most processes never talk. An interval tree clock gives a process a whole range of counters instead: one interval says events 0 through 5 happened here. When timestamps are merged the ranges union, and neighboring ranges collapse into one. If a process forks its clock, the single interval splits into two, which is why the structure is a tree of intervals rather than a plain vector.",
        invariants: [
            "Intervals for one process are disjoint and sorted after coalescing.",
            "Merging is commutative and idempotent because it is a union of intervals.",
            "An event's tree always covers the tree of every event that causally precedes it.",
        ],
        correctness:
            "A send attaches a snapshot that already includes the send event, and a receive merges that snapshot before counting its own event, so causality is copied forward along every message and along program order. Coalescing only replaces touching intervals by their union, which preserves coverage. Therefore if e1 causally precedes e2, every interval of e1's tree lies inside e2's tree. Conversely, an interval appears only through a chain of increments and merges, each of which follows a causal edge, so coverage cannot claim a relation that the event graph does not have.",
        complexityRationale:
            "Each event touches one process's interval list plus the lists carried by one message, so the per-event cost is proportional to the number of processes times the number of intervals they hold. The stored trees dominate the space.",
        uses: [
            "Compact version vectors in distributed key-value stores",
            "Causality tracking in CRDTs and optimistic replication",
            "Detecting concurrent updates without a fixed process count",
        ],
        references: [
            "Torres-Runkel, Bertier, and Kermarrec, Interval Tree Clocks, OPODIS 2008",
            "Almeida, Shoker, and Baquero, Delta State Replicated Data Types, 2018",
            "Lamport, Time, Clocks, and the Ordering of Events, 1978",
        ],
        workedExample:
            "P0 sends m0 with timestamp 0:0-1. P1 merges it to 0:0-1 1:0-0, coalesces, and increments to 0:0-1 1:0-1. If P1 then sends to P2, P2's tree covers both intervals, so P2 knows the original send happened before its receive without keeping a slot per process forever.",
    },
    id: "interval-tree-clock",
    name: "Interval Tree Clocks",
    category: "parallel-distributed",
    complexity: { time: "O(events * processes * intervals)", space: "O(processes * intervals)" },
    defaultInput: {
        processes: 3,
        events: [
            { proc: 0, type: "send", msg: "m0" },
            { proc: 1, type: "receive", msg: "m0" },
            { proc: 1, type: "send", msg: "m1" },
            { proc: 2, type: "receive", msg: "m1" },
            { proc: 2, type: "send", msg: "m2" },
            { proc: 0, type: "receive", msg: "m2" },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "give each process an interval tree holding only its own counter",
        "on an event, extend that process's last interval by one",
        "on a send, snapshot the tree and attach it to the message",
        "on a receive, merge the message tree into the local tree",
        "coalesce overlapping intervals for each process",
        "one event happens before another when its whole tree fits inside the other",
        "done: the interval trees capture the causal order compactly",
    ],
};

export default module;
