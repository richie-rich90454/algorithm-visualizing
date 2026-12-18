/**
 * numa-page-migration.ts - NUMA Page Migration (Teaching Model)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * On a non-uniform memory access machine each processor socket owns part of
 * the memory. A thread that touches a page stored on another socket pays a
 * remote-access penalty. The kernel samples these accesses, and when a page
 * keeps attracting remote faults it migrates the page to the socket that is
 * using it. This module replays a fixed access trace, counts local and remote
 * accesses, migrates pages past a fault threshold, and periodically scans to
 * decay stale counters.
 *
 * It is a deterministic teaching model, not a real kernel scheduler.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(a + p * scans) for a accesses and p pages
 *   Space: O(p + n) for page ownership and node state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each memory node is a graph node labeled with its page count and hits.
 *   - A migration is drawn as a directed edge from the old owner to the new.
 *   - Metadata carries page ownership, fault counters, and the local ratio.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface NumaInput {
    nodes?: number;
    pages?: number;
    accesses?: number[][];
    threshold?: number;
    scanInterval?: number;
}

export interface NumaResult {
    owner: number[];
    migrations: number;
    local: number;
    remote: number;
    events: Array<{ index: number; from: number; to: number; page: number }>;
}

/** Reference simulation of the documented policy. */
export function simulateNuma(
    nodeCount: number,
    pageCount: number,
    accesses: number[][],
    threshold: number,
): NumaResult {
    const owner = Array.from({ length: pageCount }, (_, page) => page % nodeCount);
    const faults = Array.from({ length: pageCount }, () => 0);
    const events: Array<{ index: number; from: number; to: number; page: number }> = [];
    let local = 0;
    let remote = 0;
    accesses.forEach((pair, index) => {
        const node = pair[0] ?? 0;
        const page = pair[1] ?? 0;
        if ((owner[page] ?? 0) === node) {
            local += 1;
        } else {
            remote += 1;
            faults[page] = (faults[page] ?? 0) + 1;
            if ((faults[page] ?? 0) >= threshold) {
                events.push({ index, from: owner[page] ?? 0, to: node, page });
                owner[page] = node;
                faults[page] = 0;
            }
        }
    });
    return { owner, migrations: events.length, local, remote, events };
}

/** Node entities with per-node page counts and access counters. */
function makeNodes(
    nodeCount: number,
    owner: number[],
    localByNode: number[],
    remoteByNode: number[],
    active: number | null,
): VisualEntity[] {
    return Array.from({ length: nodeCount }, (_, index) => {
        const pages = owner.filter((entry) => entry === index).length;
        const state: EntityState =
            index === active ? "comparing" : pages > 0 ? "idle" : "unvisited";
        return {
            id: `node-${index}`,
            type: "node" as const,
            label: `N${index} pages=${pages} local=${localByNode[index] ?? 0} remote=${remoteByNode[index] ?? 0}`,
            value: index,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { role: "numa-node", index, pages },
        };
    });
}

/** The NUMA migration generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NumaInput | null) ?? {};
    const nodeCount =
        typeof task.nodes === "number" ? Math.max(1, Math.min(4, Math.floor(task.nodes))) : 2;
    const pageCount =
        typeof task.pages === "number" ? Math.max(1, Math.min(8, Math.floor(task.pages))) : 4;
    const accesses =
        Array.isArray(task.accesses) && task.accesses.length > 0
            ? task.accesses.map((pair) => [
                  Math.max(0, pair[0] ?? 0) % nodeCount,
                  Math.max(0, pair[1] ?? 0) % pageCount,
              ])
            : [
                  [0, 0],
                  [1, 0],
                  [0, 1],
                  [1, 0],
                  [1, 1],
                  [0, 2],
                  [1, 2],
                  [1, 2],
                  [0, 0],
                  [1, 0],
                  [0, 3],
                  [1, 3],
              ];
    const threshold =
        typeof task.threshold === "number" ? Math.max(1, Math.floor(task.threshold)) : 2;
    const scanInterval =
        typeof task.scanInterval === "number" ? Math.max(1, Math.floor(task.scanInterval)) : 4;

    const owner = Array.from({ length: pageCount }, (_, page) => page % nodeCount);
    const faults = Array.from({ length: pageCount }, () => 0);
    const localByNode = Array.from({ length: nodeCount }, () => 0);
    const remoteByNode = Array.from({ length: nodeCount }, () => 0);
    let local = 0;
    let remote = 0;
    let migrations = 0;
    let step = 0;

    const meta = (): Record<string, number | string | number[]> => ({
        nodes: nodeCount,
        pages: pageCount,
        owner: [...owner],
        faults: [...faults],
        local,
        remote,
        migrations,
        localRatio: local + remote > 0 ? Number((local / (local + remote)).toFixed(3)) : 0,
        threshold,
    });

    yield {
        stepNumber: step,
        entities: makeNodes(nodeCount, owner, localByNode, remoteByNode, null),
        edges: [],
        description: `${pageCount} page(s) start round robin across ${nodeCount} node(s); migration threshold ${threshold}.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: meta(),
    };
    step += 1;

    for (let index = 0; index < accesses.length; index += 1) {
        const [node, page] = accesses[index] as [number, number];
        yield {
            stepNumber: step,
            entities: makeNodes(nodeCount, owner, localByNode, remoteByNode, node),
            edges: [],
            description: `Access ${index}: a thread on node ${node} touches page ${page}, owned by node ${owner[page]}.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: meta(),
        };
        step += 1;

        if (owner[page] === node) {
            local += 1;
            localByNode[node] = (localByNode[node] ?? 0) + 1;
            yield {
                stepNumber: step,
                entities: makeNodes(nodeCount, owner, localByNode, remoteByNode, node),
                edges: [],
                description: `Page ${page} already lives on node ${node}: a local access.`,
                codeLineNumber: 2,
                layout: "graph",
                meta: meta(),
            };
            step += 1;
        } else {
            remote += 1;
            remoteByNode[node] = (remoteByNode[node] ?? 0) + 1;
            faults[page] = (faults[page] ?? 0) + 1;
            yield {
                stepNumber: step,
                entities: makeNodes(nodeCount, owner, localByNode, remoteByNode, node),
                edges: [],
                description: `Page ${page} lives on node ${owner[page]}: a remote access, fault counter now ${faults[page]}.`,
                codeLineNumber: 2,
                layout: "graph",
                meta: meta(),
            };
            step += 1;

            if ((faults[page] ?? 0) >= threshold) {
                const from = owner[page] ?? 0;
                owner[page] = node;
                faults[page] = 0;
                migrations += 1;
                const edges: VisualEdge[] = [
                    {
                        id: `migrate-${index}`,
                        sourceId: `node-${from}`,
                        targetId: `node-${node}`,
                        label: `page ${page}`,
                        state: "active",
                        directed: true,
                    },
                ];
                yield {
                    stepNumber: step,
                    entities: makeNodes(nodeCount, owner, localByNode, remoteByNode, node),
                    edges,
                    description: `Fault counter reached ${threshold}: migrate page ${page} from node ${from} to node ${node}.`,
                    codeLineNumber: 2,
                    layout: "graph",
                    meta: meta(),
                };
                step += 1;
            } else {
                yield {
                    stepNumber: step,
                    entities: makeNodes(nodeCount, owner, localByNode, remoteByNode, node),
                    edges: [],
                    description: `Fault counter ${faults[page]} is below ${threshold}: keep page ${page} where it is.`,
                    codeLineNumber: 3,
                    layout: "graph",
                    meta: meta(),
                };
                step += 1;
            }
        }

        if ((index + 1) % scanInterval === 0) {
            const idle = faults.filter((value) => value === 0).length;
            for (let page = 0; page < faults.length; page += 1) {
                faults[page] = Math.max(0, (faults[page] ?? 0) - 1);
            }
            yield {
                stepNumber: step,
                entities: makeNodes(nodeCount, owner, localByNode, remoteByNode, null),
                edges: [],
                description: `Periodic scan: ${idle} page(s) idle; decay every fault counter by one.`,
                codeLineNumber: 4,
                layout: "graph",
                meta: meta(),
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeNodes(nodeCount, owner, localByNode, remoteByNode, null),
        edges: [],
        description: `Done: ${migrations} migration(s), ${local} local and ${remote} remote access(es), local ratio ${(local + remote > 0 ? local / (local + remote) : 0).toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: meta(),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Memory is attached to sockets, but threads can run anywhere. A page that a distant socket keeps reading is better off moved closer. The kernel watches remote faults, and once a page crosses a threshold it migrates the page to the socket that wants it. Periodic scans discount old counters so a page that was hot once but is cold now does not keep moving.",
        invariants: [
            "Every page has exactly one owner at all times.",
            "A page only migrates to a node that just accessed it.",
            "Local plus remote accesses equals the number of accesses processed.",
            "Fault counters are non-negative and reset on migration.",
        ],
        correctness:
            "Each access either finds the page local or records one remote fault on the accessing node. When the counter reaches the threshold the owner is changed to that node and the counter reset, so the next access from the same node is local. The scan only decreases counters, so it can delay a migration but never create one. The companion test compares the frame stream against an independent simulation and checks that ownership stays a total function.",
        complexityRationale:
            "Each access does constant work plus a possible migration, and each scan walks the pages, so the total is O(a + p * scans). Ownership and counters need one entry per page and per node.",
        uses: [
            "NUMA-aware memory placement in databases and virtual machines",
            "Automatic page migration in Linux NUMA balancing",
            "Understanding locality in multi-socket servers",
        ],
        references: [
            "Lameter, NUMA: A Survey of NUMA Support in Linux, 2012",
            "Gaud, Lachaize, Lepers, and Quema, The Case for Automatic NUMA Balancing, 2015",
        ],
        workedExample:
            "Two nodes own pages 0 and 2, and 1 and 3, respectively. Node 1 touches page 0 once, a remote fault with counter 1. It touches page 0 again: the counter reaches 2, so page 0 migrates to node 1. The next touch is local, and the local ratio rises.",
    },
    id: "numa-page-migration",
    name: "NUMA Page Migration",
    category: "production-systems",
    complexity: { time: "O(a + p * scans)", space: "O(p + n)" },
    defaultInput: {
        nodes: 2,
        pages: 4,
        accesses: [
            [0, 0],
            [1, 0],
            [0, 1],
            [1, 0],
            [1, 1],
            [0, 2],
            [1, 2],
            [1, 2],
            [0, 0],
            [1, 0],
            [0, 3],
            [1, 3],
        ],
        threshold: 2,
        scanInterval: 4,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "place every page on a home node and read the access trace",
        "for each memory access by a thread running on some node",
        "if the page already lives on that node, count a local access; otherwise count a remote access and raise its fault counter; if the counter reaches the threshold, migrate the page to that node",
        "otherwise keep the page in place until the scan decays the counter",
        "periodically scan: decay counters and note idle pages",
        "done: report migrations, local accesses, and the local ratio",
    ],
};

export default module;
