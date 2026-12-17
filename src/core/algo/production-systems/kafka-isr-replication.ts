/**
 * kafka-isr-replication.ts - Kafka In-Sync Replica Replication
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Kafka partition has one leader and a set of in-sync replicas (ISR).
 * Producers append to the leader's log, and followers pull from the leader to
 * catch up. The high watermark is the smallest log end offset in the ISR: every
 * record below it is committed and visible to consumers. A follower that falls
 * behind the leader for too long leaves the ISR, so its offset no longer holds
 * the high watermark back. When the leader fails, a surviving ISR member takes
 * over; a returning replica must truncate to the high watermark before it can
 * rejoin.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * r) for n events over r replicas
 *   Space: O(r) for the offsets and the ISR set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows each replica's role: leader, follower, or offline.
 *   - Row 1 shows log end offsets, row 2 ISR membership.
 *   - Row 3 shows the high watermark, committed offset, and leader epoch.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface IsrCluster {
    leader: number;
    isr: number[];
    leo: number[];
    online: boolean[];
    hw: number;
    committed: number;
    epoch: number;
    unclean: boolean;
}

export function isrInit(replicas: number): IsrCluster {
    return {
        leader: 0,
        isr: Array.from({ length: replicas }, (_unused, i) => i),
        leo: Array.from({ length: replicas }, () => 0),
        online: Array.from({ length: replicas }, () => true),
        hw: 0,
        committed: 0,
        epoch: 0,
        unclean: false,
    };
}

/** The high watermark is the smallest log end offset in the ISR. */
export function recomputeHighWatermark(cluster: IsrCluster): number {
    if (cluster.isr.length === 0) {
        return cluster.hw;
    }
    const hw = Math.min(...cluster.isr.map((replica) => cluster.leo[replica]!));
    cluster.hw = hw;
    cluster.committed = hw;
    return hw;
}

export function isrProduce(cluster: IsrCluster): number {
    cluster.leo[cluster.leader] = (cluster.leo[cluster.leader] ?? 0) + 1;
    recomputeHighWatermark(cluster);
    return cluster.leo[cluster.leader]! - 1;
}

export function isrFetch(cluster: IsrCluster, replica: number): boolean {
    if (replica === cluster.leader || !cluster.online[replica]) {
        return false;
    }
    cluster.leo[replica] = cluster.leo[cluster.leader]!;
    let rejoined = false;
    if (!cluster.isr.includes(replica) && cluster.leo[replica]! >= cluster.hw) {
        cluster.isr.push(replica);
        cluster.isr.sort((a, b) => a - b);
        rejoined = true;
    }
    recomputeHighWatermark(cluster);
    return rejoined;
}

export function isrTimeout(cluster: IsrCluster, replica: number): boolean {
    const at = cluster.isr.indexOf(replica);
    if (
        replica === cluster.leader ||
        at < 0 ||
        cluster.leo[replica]! >= cluster.leo[cluster.leader]!
    ) {
        return false;
    }
    cluster.isr.splice(at, 1);
    recomputeHighWatermark(cluster);
    return true;
}

export function isrFailover(cluster: IsrCluster): number {
    const previous = cluster.leader;
    cluster.online[previous] = false;
    cluster.isr = cluster.isr.filter((replica) => replica !== previous);
    let next = -1;
    if (cluster.isr.length > 0) {
        next = cluster.isr.reduce(
            (best, replica) => (cluster.leo[replica]! > cluster.leo[best]! ? replica : best),
            cluster.isr[0]!,
        );
        cluster.unclean = false;
    } else {
        const candidates = cluster.online
            .map((online, replica) => ({ online, replica }))
            .filter((entry) => entry.online);
        if (candidates.length === 0) {
            cluster.leader = previous;
            cluster.unclean = true;
            cluster.epoch += 1;
            return previous;
        }
        next = candidates.reduce(
            (best, entry) =>
                cluster.leo[entry.replica]! > cluster.leo[best.replica]! ? entry : best,
            candidates[0]!,
        ).replica;
        cluster.unclean = true;
    }
    cluster.leader = next;
    cluster.epoch += 1;
    if (cluster.isr.length > 0) {
        recomputeHighWatermark(cluster);
    }
    return next;
}

export function isrRejoin(cluster: IsrCluster, replica: number): void {
    cluster.online[replica] = true;
    cluster.leo[replica] = Math.min(cluster.leo[replica]!, cluster.hw);
}

const MIN_COLS = 3;

function makeCells(
    cluster: IsrCluster,
    replicas: number,
    active: number,
    phase: string,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const cols = Math.max(replicas, MIN_COLS);
    const role = (replica: number): string =>
        !cluster.online[replica] ? "offline" : replica === cluster.leader ? "leader" : "follower";
    const states = (row: number, col: number): EntityState => {
        if (phase === "done") return "sorted";
        if (col === active) return "active";
        if (row === 2 && col < replicas && !cluster.isr.includes(col)) return "error";
        if (row === 3 && col === 0) return "sorted";
        return "idle";
    };
    const labels: string[][] = [
        Array.from({ length: cols }, (_unused, replica) =>
            replica < replicas ? `R${replica}:${role(replica)}` : "-",
        ),
        Array.from({ length: cols }, (_unused, replica) =>
            replica < replicas ? `LEO=${cluster.leo[replica] ?? 0}` : "-",
        ),
        Array.from({ length: cols }, (_unused, replica) =>
            replica < replicas ? (cluster.isr.includes(replica) ? "ISR" : "out") : "-",
        ),
        [
            `HW=${cluster.hw}`,
            `C=${cluster.committed}`,
            `E=${cluster.epoch}`,
            ...Array.from({ length: cols - 3 }, () => "-"),
        ],
    ];
    for (let row = 0; row < 4; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const label = labels[row]![col] ?? "-";
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: label,
                state: states(row, col),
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

interface IsrEvent {
    type: "produce" | "fetch" | "timeout" | "failover" | "rejoin";
    replica?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { replicas?: number; events?: IsrEvent[] } | null) ?? {};
    const replicas = Math.max(2, Math.min(3, Math.floor(Number(task.replicas ?? 3)) || 3));
    const events: IsrEvent[] =
        Array.isArray(task.events) && task.events.length > 0
            ? task.events
            : [
                  { type: "produce" },
                  { type: "produce" },
                  { type: "produce" },
                  { type: "fetch", replica: 1 },
                  { type: "fetch", replica: 2 },
                  { type: "produce" },
                  { type: "timeout", replica: 2 },
                  { type: "fetch", replica: 1 },
                  { type: "produce" },
                  { type: "failover" },
                  { type: "rejoin", replica: 0 },
                  { type: "fetch", replica: 0 },
              ];
    const cluster = isrInit(replicas);
    let step = 0;
    let produced = 0;
    let lastOffset = -1;

    const emit = (
        description: string,
        codeLine: number,
        active: number,
        phase: string,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(cluster, replicas, active, phase),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "grid",
            meta: {
                rows: 4,
                cols: Math.max(replicas, MIN_COLS),
                leader: cluster.leader,
                isr: [...cluster.isr],
                leo: [...cluster.leo],
                hw: cluster.hw,
                committed: cluster.committed,
                epoch: cluster.epoch,
                unclean: cluster.unclean,
                produced,
                lastOffset,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Partition with ${replicas} replicas: R0 leads and every replica starts in the in-sync set at offset zero.`,
        0,
        0,
        "setup",
    );

    for (const event of events) {
        if (event.type === "produce") {
            const offset = isrProduce(cluster);
            produced += 1;
            lastOffset = offset;
            yield emit(
                `The leader appends record ${offset} and its log end offset becomes ${cluster.leo[cluster.leader]}.`,
                1,
                cluster.leader,
                "produce",
            );
            yield emit(
                `High watermark recomputed as the minimum ISR log end offset: HW = ${cluster.hw}.`,
                3,
                cluster.leader,
                "watermark",
            );
            yield emit(
                cluster.hw > offset
                    ? `acks=all for record ${offset} is satisfied because HW ${cluster.hw} already covers it.`
                    : `acks=all for record ${offset} is still waiting: HW ${cluster.hw} does not cover it yet.`,
                5,
                cluster.leader,
                "ack",
            );
        } else if (event.type === "fetch" && typeof event.replica === "number") {
            const replica = event.replica;
            const before = cluster.leo[replica] ?? 0;
            const rejoined = isrFetch(cluster, replica);
            yield emit(
                `R${replica} fetches from the leader and advances from ${before} to ${cluster.leo[replica]}${rejoined ? ", rejoining the ISR" : ""}.`,
                2,
                replica,
                "fetch",
            );
            yield emit(
                `High watermark stays at the minimum ISR offset: HW = ${cluster.hw}.`,
                3,
                replica,
                "watermark",
            );
        } else if (event.type === "timeout" && typeof event.replica === "number") {
            const removed = isrTimeout(cluster, event.replica);
            yield emit(
                removed
                    ? `R${event.replica} lagged past the timeout and left the ISR; it no longer holds the high watermark back.`
                    : `R${event.replica} is caught up or ineligible, so the timeout changes nothing.`,
                4,
                event.replica,
                "timeout",
            );
        } else if (event.type === "failover") {
            const previous = cluster.leader;
            const next = isrFailover(cluster);
            yield emit(
                `R${previous} failed; R${next} becomes leader for epoch ${cluster.epoch}${cluster.unclean ? " in an unclean election that can lose committed data" : " from the ISR"}.`,
                6,
                next,
                "failover",
            );
        } else if (event.type === "rejoin" && typeof event.replica === "number") {
            isrRejoin(cluster, event.replica);
            yield emit(
                `R${event.replica} returns, truncates its log to HW ${cluster.hw}, and waits to catch up before rejoining the ISR.`,
                7,
                event.replica,
                "rejoin",
            );
        }
    }

    yield emit(
        `Done: HW ${cluster.hw}, committed offset ${cluster.committed}, ISR ${cluster.isr.map((replica) => `R${replica}`).join(", ") || "empty"}, epoch ${cluster.epoch}.`,
        8,
        cluster.leader,
        "done",
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of the leader as the writer and the in-sync followers as witnesses. A record is committed only when every witness has stored it, which is exactly the smallest of their log end offsets. Keeping a slow follower in the witness set would stall consumers, so Kafka removes it after a timeout; keeping a fast one lets the high watermark move. If the leader dies, only a witness is allowed to take over, because only a witness is guaranteed to hold the committed prefix.",
        invariants: [
            "The high watermark never exceeds the log end offset of any ISR member.",
            "Every record below the high watermark is present on every ISR member.",
            "The leader is always an ISR member while the ISR is nonempty.",
            "A replica outside the ISR cannot become leader in a clean election.",
        ],
        correctness:
            "Followers copy the leader's log in order, so any ISR member holds every record below the minimum ISR offset, which is the high watermark. Consumers read only below the high watermark, so they never see a record that a future leader might lack. On a clean failover the new leader is chosen from the ISR and its log end offset is at least the high watermark, preserving committed records. A returning replica truncates to the high watermark before fetching, which removes any uncommitted suffix that could diverge from the new leader.",
        complexityRationale:
            "Each event updates a constant number of counters and, at worst, scans the r ISR members to recompute the minimum, so n events cost O(n * r) time. The offsets, roles, and ISR set use O(r) space.",
        uses: [
            "Replicated commit logs in Kafka and similar pull-based systems",
            "Teaching the difference between committed and acknowledged records",
            "Reasoning about data loss during unclean leader election",
        ],
        references: [
            "Kreps, Narkhede, and Rao, Kafka: a Distributed Messaging System for Log Processing, 2011",
            "Wang et al., Building a Replicated Logging System with Apache Kafka, 2015",
            "Kafka documentation, replication and in-sync replicas",
        ],
        workedExample:
            "Three replicas start at offset zero. The leader appends three records, so it is at 3 while the followers are at 0 and the high watermark stays 0. Both followers fetch and reach 3, so the high watermark becomes 3 and all three records are committed. The leader appends a fourth record; one follower times out and leaves the ISR; the remaining follower fetches to 4 and the high watermark advances to 4. When the leader fails, that follower is the only ISR member and becomes leader at offset 4, while the old leader truncates back to 4 when it returns.",
    },
    id: "kafka-isr-replication",
    name: "Kafka In-Sync Replica Replication",
    category: "production-systems",
    complexity: { time: "O(n * r)", space: "O(r)" },
    defaultInput: {
        replicas: 3,
        events: [
            { type: "produce" },
            { type: "produce" },
            { type: "produce" },
            { type: "fetch", replica: 1 },
            { type: "fetch", replica: 2 },
            { type: "produce" },
            { type: "timeout", replica: 2 },
            { type: "fetch", replica: 1 },
            { type: "produce" },
            { type: "failover" },
            { type: "rejoin", replica: 0 },
            { type: "fetch", replica: 0 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with every replica in the in-sync set and all offsets at zero",
        "the leader appends each produced record and advances its log end offset",
        "followers fetch from the leader and advance to the leader's log end offset",
        "the high watermark is the minimum log end offset across the in-sync replicas",
        "a follower that lags past the timeout leaves the in-sync set",
        "a producer with acks=all waits until the high watermark covers its record",
        "on leader failure the in-sync replica with the longest log becomes leader",
        "a returning replica truncates to the high watermark before it can rejoin",
        "done: report committed offset, high watermark, and the in-sync set",
    ],
};

export default module;
