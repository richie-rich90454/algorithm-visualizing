/**
 * herlihy-universal-construction.ts - Wait-Free Universal Construction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A universal construction turns any sequential object into a wait-free
 * concurrent one. Each process announces its next operation in a shared slot,
 * everyone scans the slots, a consensus object agrees on one announced
 * operation, and whoever is running applies it to the shared object and
 * publishes the result. Because every process performs the apply step, a slow
 * or paused owner cannot stop the others from completing its operation. This
 * teaching model uses a max register and replaces the consensus object with a
 * deterministic rule: the oldest announced sequence number wins.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(total operations * processes) for the deterministic simulation
 *   Space: O(processes) for the announce slots and results
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row zero holds one announce slot per process.
 *   - Row one shows the object state, the applied count, and the decider.
 *   - Row two shows the latest result each process has collected.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Operation {
    type: "write" | "read";
    value?: number;
}

interface Announcement {
    owner: number;
    seq: number;
    op: Operation;
}

function describeOp(op: Operation | undefined): string {
    if (!op) return "-";
    return op.type === "write" ? `W(${op.value ?? 0})` : "R";
}

function makeCells(
    announce: Array<Announcement | null>,
    state: number,
    applied: number,
    decider: number,
    results: number[][],
    chosen: number,
): VisualEntity[] {
    const cells: VisualEntity[] = announce.map((slot, index) => ({
        id: `slot-${index}`,
        type: "cell" as const,
        label: `P${index}: ${slot ? `${describeOp(slot.op)}#${slot.seq}` : "-"}`,
        value: slot ? slot.seq : 0,
        state: (index === chosen ? "comparing" : slot ? "active" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, seq: slot ? slot.seq : -1, owner: slot ? slot.owner : -1 },
    }));
    cells.push({
        id: "state",
        type: "cell",
        label: `state max = ${state}`,
        value: state,
        state: "sorted",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: 0 },
    });
    cells.push({
        id: "applied",
        type: "cell",
        label: `applied ${applied}`,
        value: applied,
        state: "highlight",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: 1 },
    });
    cells.push({
        id: "decider",
        type: "cell",
        label: `decider P${decider}`,
        value: decider,
        state: "highlight",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: 2 },
    });
    results.forEach((perProcess, index) => {
        cells.push({
            id: `result-${index}`,
            type: "cell",
            label: `P${index} result ${perProcess.length > 0 ? perProcess[perProcess.length - 1] : "-"}`,
            value: perProcess.length > 0 ? perProcess[perProcess.length - 1]! : -1,
            state: "visited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 2, col: index, count: perProcess.length },
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { processes?: Operation[][] } | null) ?? {};
    const processes: Operation[][] = Array.isArray(task.processes)
        ? task.processes.slice(0, 4).map((list) => (Array.isArray(list) ? list : []))
        : [
              [{ type: "write", value: 5 }, { type: "read" }],
              [{ type: "write", value: 9 }, { type: "read" }],
              [{ type: "write", value: 2 }],
          ];
    const n = Math.max(1, processes.length);
    const totalOps = processes.reduce((sum, list) => sum + list.length, 0);

    const announce: Array<Announcement | null> = new Array<Announcement | null>(n).fill(null);
    const cursor = new Array<number>(n).fill(0);
    const results: number[][] = Array.from({ length: n }, () => []);
    const decisions: Array<{ owner: number; op: Operation; result: number }> = [];
    let seq = 0;
    let state = 0;
    let applied = 0;
    let step = 0;

    const frame = (
        line: number,
        description: string,
        chosen: number,
        decider: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(announce, state, applied, decider, results, chosen),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { ...meta, state, applied, totalOps },
    });

    yield frame(0, `Universal construction for a max register with ${n} processes and ${totalOps} operations.`, -1, 0, {
        phase: "init",
        processes: n,
    });

    const maxRounds = totalOps * 4 + 8;
    for (let round = 0; round < maxRounds && applied < totalOps; round += 1) {
        const decider = (round + 1) % n;

        for (let p = 0; p < n; p += 1) {
            if (announce[p] === null && cursor[p]! < processes[p]!.length) {
                const op = processes[p]![cursor[p]!]!;
                seq += 1;
                announce[p] = { owner: p, seq, op };
                yield frame(1, `Process ${p} announces ${describeOp(op)} with sequence ${seq}.`, p, decider, {
                    phase: "announce",
                    process: p,
                    seq,
                });
            }
        }

        const pending = announce
            .map((slot, index) => ({ slot, index }))
            .filter((entry): entry is { slot: Announcement; index: number } => entry.slot !== null);
        if (pending.length === 0) continue;

        yield frame(
            2,
            `Scan finds ${pending.length} announced operation(s): ${pending.map((entry) => `P${entry.index} ${describeOp(entry.slot.op)}#${entry.slot.seq}`).join(", ")}.`,
            -1,
            decider,
            { phase: "scan", pending: pending.length },
        );

        const winner = pending.reduce((best, entry) => (entry.slot.seq < best.slot.seq ? entry : best));
        yield frame(
            3,
            `Consensus picks ${describeOp(winner.slot.op)}#${winner.slot.seq} from P${winner.index}, the oldest announcement.`,
            winner.index,
            decider,
            { phase: "decide", owner: winner.index, seq: winner.slot.seq },
        );

        const op = winner.slot.op;
        if (op.type === "write") state = Math.max(state, op.value ?? 0);
        const result = state;
        announce[winner.index] = null;
        applied += 1;
        decisions.push({ owner: winner.index, op, result });
        yield frame(
            4,
            `Apply ${describeOp(op)} from P${winner.index}: the max register becomes ${state}.`,
            winner.index,
            decider,
            { phase: "apply", owner: winner.index, result },
        );

        results[winner.index]!.push(result);
        cursor[winner.index] = (cursor[winner.index] ?? 0) + 1;
        yield frame(
            5,
            `Publish result ${result} for P${winner.index}.`,
            winner.index,
            decider,
            { phase: "publish", owner: winner.index, result },
        );
        yield frame(
            6,
            `P${winner.index} collects result ${result} and will announce its next operation.`,
            winner.index,
            decider,
            { phase: "collect", owner: winner.index, result },
        );

        const helper = winner.index !== decider;
        yield frame(
            7,
            helper
                ? `Process ${decider} applied P${winner.index}'s operation, so the owner did not have to be running.`
                : `Process ${decider} applied its own operation; every process still helps the others.`,
            winner.index,
            decider,
            { phase: "help", helper, decider, owner: winner.index },
        );
    }

    yield frame(8, `Done: the max register holds ${state} after ${applied} operations; decisions ${decisions.map((d) => `${d.op.type === "write" ? "W" : "R"}${d.result}`).join(" ")}.`, -1, -1, {
        phase: "done",
        decisions: decisions.map((d) => `${d.owner}:${d.op.type}:${d.result}`).join(","),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of locking an object, every process writes what it wants to do into a shared slot. Anyone who is running looks at all the slots, agrees with the others on which operation comes next, performs it, and leaves the answer where the owner can find it. A process that is descheduled simply has its work done by someone else, which is why the scheme is wait-free.",
        invariants: [
            "An operation is applied exactly once, because clearing its slot happens together with the apply step.",
            "The object state equals the sequential result of the applied operations in decision order.",
            "A process only announces its next operation after collecting the previous result.",
            "Every announced operation is eventually chosen because sequence numbers only increase.",
        ],
        correctness:
            "The sequence numbers give a total order on announcements, and the decision rule always takes the smallest outstanding one, so no announcement is starved. Applying the operation to the single shared state and publishing the result is atomic in this simulation, and helping means the owner need not run for progress. By induction the state after k decisions is the sequential execution of those k operations, so every read sees the writes decided before it, exactly as a sequential max register would.",
        complexityRationale:
            "Each round announces at most one operation per process and applies one operation, so there are O(total operations) decisions with an O(processes) scan each. The slots, results, and state need O(processes) space.",
        uses: [
            "The theoretical basis for wait-free concurrent objects",
            "Teaching how helping removes blocking",
            "A stepping stone to practical universal constructions and software transactional memory",
        ],
        references: [
            "Herlihy, Wait-Free Synchronization, 1991",
            "Herlihy and Shavit, The Art of Multiprocessor Programming, chapter 6",
        ],
        workedExample:
            "P0 announces W(5)#1, P1 announces W(9)#2, and P2 announces W(2)#3. The smallest sequence is 1, so W(5) is applied and the state becomes 5. Then W(9) makes it 9 and W(2) leaves it 9. A later read by P0 or P1 returns 9 even though P2 never ran the apply step itself.",
    },
    id: "herlihy-universal-construction",
    name: "Herlihy's Universal Construction",
    category: "parallel-distributed",
    complexity: { time: "O(ops * processes)", space: "O(processes)" },
    defaultInput: {
        processes: [
            [{ type: "write", value: 5 }, { type: "read" }],
            [{ type: "write", value: 9 }, { type: "read" }],
            [{ type: "write", value: 2 }],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the shared slots, the object state, and each process's operation list",
        "each process announces its next operation with a new sequence number",
        "scan every announced slot to see the pending operations",
        "agree on one operation, here the one with the smallest sequence number",
        "apply the chosen operation to the shared object state",
        "publish the result for the operation's owner",
        "the owner collects the result and moves to its next operation",
        "helpers repeat the scan and apply steps, so no owner can block progress",
        "done: report the final state and every result",
    ],
};

export default module;
