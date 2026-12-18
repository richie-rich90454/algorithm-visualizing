/**
 * hirschberg-sinclair-election.ts - Hirschberg-Sinclair Ring Election
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Processes sit on a ring and each has a distinct identifier. In phase k a
 * surviving process probes 2^k hops in both directions and keeps its candidacy
 * only if its identifier is larger than every identifier it hears. The probe
 * distance doubles each phase, so after O(log n) phases the largest identifier
 * is the only candidate left. Defeated processes stop competing and merely
 * relay, which keeps the total number of messages at O(n log n) instead of the
 * O(n^2) a naive all-pairs comparison would need.
 *
 * ---------------------------------------------------------------------------
 * Scope of the model
 * ---------------------------------------------------------------------------
 * This simulates the comparison structure synchronously on a bidirectional
 * ring. It counts probe messages but does not model link failures, asynchrony,
 * or message loss. Identifiers are assumed distinct; duplicates are broken by
 * ring position.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) messages over O(log n) phases
 *   Space: O(n) for the ring state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes are processes in ring order, edges are the directed ring links.
 *   - Surviving candidates are yellow, defeated processes are grey.
 *   - meta tracks the phase, probe distance, survivors, and message count.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface ElectionInput {
    ids?: number[];
}

const DEFAULT_IDS = [5, 1, 7, 3, 6, 2, 4];

function makeNodes(ids: number[], active: boolean[], probeRange: Set<number>): VisualEntity[] {
    return ids.map((id, index) => {
        let state: EntityState = "unvisited";
        if (active[index]) state = probeRange.has(index) ? "comparing" : "active";
        else state = "visited";
        return {
            id: `node-${index}`,
            type: "node" as const,
            label: `${id}`,
            value: id,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, id, active: active[index] ?? false },
        };
    });
}

function makeRing(n: number): VisualEdge[] {
    if (n < 2) return [];
    return Array.from({ length: n }, (_, i) => ({
        id: `edge-${i}-${(i + 1) % n}`,
        sourceId: `node-${i}`,
        targetId: `node-${(i + 1) % n}`,
        label: "",
        state: "idle" as EntityState,
        directed: true,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ElectionInput | null) ?? {};
    const ids = Array.isArray(task.ids)
        ? task.ids.map((id, index) => (Number.isFinite(Number(id)) ? Number(id) : index))
        : DEFAULT_IDS;
    const n = ids.length;
    const active: boolean[] = Array.from({ length: n }, () => true);
    const edges = makeRing(n);

    const meta = (
        phase: number,
        distance: number,
        probes: number,
        totalProbes: number,
        extra: Record<string, number | boolean | number[]> = {},
    ) => ({
        processes: n,
        phase,
        distance,
        probes,
        totalProbes,
        survivors: active.filter(Boolean).length,
        active: active.slice(),
        leader: active.filter(Boolean).length === 1 ? (ids[active.indexOf(true)] ?? -1) : -1,
        ...extra,
    });

    let step = 0;
    let totalProbes = 0;
    const activeCount = active.filter(Boolean).length;
    const empty = new Set<number>();

    yield {
        stepNumber: step,
        entities: makeNodes(ids, active, empty),
        edges,
        description: `Place ${n} process(es) on a ring with distinct identifiers ${ids.join(", ")}.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: meta(0, 0, 0, 0),
    };
    step += 1;

    if (n > 0) {
        yield {
            stepNumber: step,
            entities: makeNodes(ids, active, empty),
            edges,
            description: "Every process starts active with the probe distance set to one.",
            codeLineNumber: 1,
            layout: "graph",
            meta: meta(0, 1, 0, 0),
        };
        step += 1;
    }

    let distance = 1;
    let phase = 0;
    while (n > 1 && distance < n) {
        const before = active.filter(Boolean).length;
        const probeRange = new Set<number>();
        for (let i = 0; i < n; i += 1) {
            if (!active[i]) continue;
            for (let d = 1; d <= distance; d += 1) {
                probeRange.add((i + d) % n);
                probeRange.add((i - d + n) % n);
            }
        }

        yield {
            stepNumber: step,
            entities: makeNodes(ids, active, probeRange),
            edges,
            description: `Phase ${phase}: ${before} active process(es) probe ${distance} hop(s) in both directions.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: meta(phase, distance, 2 * distance * before, totalProbes),
        };
        step += 1;

        const next = active.slice();
        for (let i = 0; i < n; i += 1) {
            if (!active[i]) continue;
            const own = ids[i] ?? 0;
            let beatsAll = true;
            for (let d = 1; d <= distance; d += 1) {
                const rightIndex = (i + d) % n;
                const leftIndex = (i - d + n) % n;
                const right = ids[rightIndex] ?? 0;
                const left = ids[leftIndex] ?? 0;
                // Duplicate identifiers are broken by ring position, so exactly
                // one candidate survives even when ids repeat.
                const rightWins = right > own || (right === own && rightIndex > i);
                const leftWins = left > own || (left === own && leftIndex > i);
                if (rightWins || leftWins) {
                    beatsAll = false;
                    break;
                }
            }
            if (!beatsAll) (next as boolean[])[i] = false;
        }
        const probes = 2 * distance * before;
        totalProbes += probes;
        const defeated = next.reduce<number[]>((out, alive, index) => {
            if (active[index] && !alive) out.push(index);
            return out;
        }, []);
        for (let i = 0; i < n; i += 1) (active as boolean[])[i] = next[i] ?? false;

        yield {
            stepNumber: step,
            entities: makeNodes(ids, active, empty),
            edges,
            description: `Phase ${phase}: each candidate compares with every probed identifier; ${defeated.length} process(es) drop out.`,
            codeLineNumber: 3,
            layout: "graph",
            meta: meta(phase, distance, probes, totalProbes, { defeated }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeNodes(ids, active, empty),
            edges,
            description: `Defeated processes become relays; ${active.filter(Boolean).length} candidate(s) remain.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: meta(phase, distance, 0, totalProbes),
        };
        step += 1;

        phase += 1;
        distance *= 2;
        yield {
            stepNumber: step,
            entities: makeNodes(ids, active, empty),
            edges,
            description: `Double the probe distance to ${distance} and repeat while it is smaller than the ring size ${n}.`,
            codeLineNumber: 5,
            layout: "graph",
            meta: meta(phase, distance, 0, totalProbes),
        };
        step += 1;
    }

    let leader = -1;
    if (n > 0) {
        leader = ids[active.indexOf(true)] ?? Math.max(...ids);
    }
    yield {
        stepNumber: step,
        entities: makeNodes(ids, active, empty),
        edges,
        description:
            n === 0
                ? "The ring is empty."
                : `Process ${leader} is the unique surviving candidate and wins the election with ${totalProbes} probe message(s).`,
        codeLineNumber: 6,
        layout: "graph",
        meta: meta(phase, distance, 0, totalProbes, { leader }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A ring election can be wasteful if every process shouts its identifier all the way around. Hirschberg and Sinclair instead let processes compete locally first: in round one, compare with your two immediate neighbors; in round two, with everyone within two hops; then four, and so on. A process that loses to someone nearby stops early, and only genuine local maxima keep paying for longer probes. After a logarithmic number of doublings only the global maximum is still standing.",
        invariants: [
            "A process is active in phase k only if its identifier is the maximum within 2^k hops on both sides.",
            "The global maximum identifier is always active.",
            "The number of active processes is nonincreasing.",
            "After the probe distance reaches the ring size, exactly one process is active.",
        ],
        correctness:
            "Suppose the maximum identifier m is defeated in some phase. Then it heard a larger identifier within the probe distance, contradicting maximality. So m survives every phase. Conversely, any other process i has m within n-1 hops, so once 2^k is at least n-1 the probe range includes m and i drops out. Hence exactly m remains. Distinct identifiers make the survivor unique; with duplicates the ring order tie-break still yields one candidate.",
        complexityRationale:
            "In phase k each active process sends 2 * 2^k probes. A process survives phase k only if it is the maximum in a window of 2^k + 1 positions, so at most n / (2^k + 1) processes are active. The messages in phase k are therefore O(n), and with O(log n) phases the total is O(n log n). The ring state is O(n).",
        uses: [
            "Leader election in token rings without a distinguished initiator",
            "Teaching message complexity versus the O(n^2) naive election",
            "Coordination in small peer-to-peer rings",
        ],
        references: [
            "Hirschberg and Sinclair, Decentralized extrema-finding in circular configurations of processors, 1980",
            "Lynch, Distributed Algorithms, Chapter 3",
            "Tanenbaum, Computer Networks, Section 4.5",
        ],
        workedExample:
            "With identifiers 5, 1, 7, 3, 6, 2, 4 around the ring, phase one keeps the local maxima 5, 7, 6, and 4. Phase two compares within two hops and keeps 7 and 6. Phase four compares within four hops, the whole ring, and 7 beats 6, so process 7 is elected.",
    },
    id: "hirschberg-sinclair-election",
    name: "Hirschberg-Sinclair Election",
    category: "parallel-distributed",
    complexity: { time: "O(n log n) messages", space: "O(n)" },
    defaultInput: {},
    visualType: "graph",
    run,
    pseudocode: [
        "place the processes on a ring with distinct identifiers",
        "mark every process active and set the probe distance to one",
        "each active process probes that many hops in both directions",
        "a process stays active only if its identifier beats every probed identifier",
        "defeated processes become relays and stop competing",
        "double the distance and repeat while it is smaller than the ring size",
        "the last active process is the leader",
    ],
};

export default module;
