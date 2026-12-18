/**
 * omega-network-routing.ts – Permutation routing through an omega network.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The omega network is a multistage interconnection network made of n stages
 * of N/2 two-by-two switches, with a perfect shuffle between consecutive
 * stages. Each source–destination pair has exactly one path: at stage s the
 * packet sits on some wire, enters switch floor(wire / 2), and leaves through
 * the port named by bit n−1−s of the destination. After the last shuffle the
 * wire index equals the destination.
 *
 * The unique-path property is also the weakness: two packets that need the
 * same switch and the same output port in the same stage collide, and the
 * network is blocking. The module routes a whole permutation and reports
 * every collision it finds.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N · log N)
 *   Space: O(N · log N)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Input ports are BLUE, switches PURPLE, output ports GREEN.
 *   - The switch and link used at the current step are YELLOW (active).
 *   - Links already carrying a path are GREEN (path); collisions turn RED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every source has a unique route for a fixed destination.
 *   - A permutation routes without blocking iff no switch output is reused.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface OmegaInput {
    ports?: number;
    permutation?: number[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as OmegaInput | null) ?? {};
    const ports = Math.max(2, Math.min(16, Math.trunc(task.ports ?? 4)));
    const stages = Math.max(1, Math.round(Math.log2(ports)));
    const size = 1 << stages;

    const fallback = Array.from({ length: size }, (_, index) => size - 1 - index);
    const supplied = Array.isArray(task.permutation) ? task.permutation : [];
    const valid =
        supplied.length === size &&
        new Set(supplied).size === size &&
        supplied.every((value) => Number.isInteger(value) && value >= 0 && value < size);
    const permutation = valid ? supplied : fallback;

    const shuffle = (wire: number): number => (wire === size - 1 ? wire : (2 * wire) % (size - 1));

    const nodes: VisualEntity[] = [];
    for (let port = 0; port < size; port += 1) {
        nodes.push({
            id: `in-${port}`,
            type: "node",
            label: `${port}`,
            value: `in-${port}`,
            state: "active",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "input", port },
        });
    }
    for (let stage = 0; stage < stages; stage += 1) {
        for (let index = 0; index < size / 2; index += 1) {
            nodes.push({
                id: `sw-${stage}-${index}`,
                type: "node",
                label: `S${stage}.${index}`,
                value: `sw-${stage}-${index}`,
                state: "visited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { kind: "switch", stage, index },
            });
        }
    }
    for (let port = 0; port < size; port += 1) {
        nodes.push({
            id: `out-${port}`,
            type: "node",
            label: `${port}`,
            value: `out-${port}`,
            state: "highlight",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "output", port },
        });
    }

    const edges: VisualEdge[] = [];
    for (let port = 0; port < size; port += 1) {
        edges.push({
            id: `entry-${port}`,
            sourceId: `in-${port}`,
            targetId: `sw-0-${Math.floor(port / 2)}`,
            label: "",
            state: "idle",
            directed: true,
        });
    }
    for (let stage = 0; stage < stages; stage += 1) {
        for (let index = 0; index < size / 2; index += 1) {
            for (let port = 0; port < 2; port += 1) {
                const outWire = 2 * index + port;
                const wire = stage + 1 < stages ? shuffle(outWire) : outWire;
                edges.push({
                    id: `link-${stage}-${index}-${port}`,
                    sourceId: `sw-${stage}-${index}`,
                    targetId:
                        stage + 1 < stages
                            ? `sw-${stage + 1}-${Math.floor(wire / 2)}`
                            : `out-${wire}`,
                    label: "",
                    state: "idle",
                    directed: true,
                });
            }
        }
    }

    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const edgeById = new Map(edges.map((edge) => [edge.id, edge]));

    let step = 0;
    const frame = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield frame(`Omega network: ${stages} stage(s) of ${size / 2} switches for ${size} ports.`, 0, {
        stages,
        switches: stages * (size / 2),
        links: edges.length,
    });

    const used = new Set<string>();
    const results: Array<[number, number, boolean]> = [];
    let totalConflicts = 0;

    for (let source = 0; source < size; source += 1) {
        const destination = permutation[source];
        yield frame(`Route source ${source} to destination ${destination}.`, 1, {
            source,
            destination,
        });

        let wire = source;
        let conflicts = 0;
        yield frame(
            `Start on wire ${wire}; the destination bits will be consumed from the top.`,
            2,
            {
                source,
                destination,
                wire,
            },
        );

        for (let stage = 0; stage < stages; stage += 1) {
            const index = Math.floor(wire / 2);
            const port = (destination >> (stages - 1 - stage)) & 1;
            yield frame(`Stage ${stage}: wire ${wire} enters switch ${index}.`, 3, {
                source,
                destination,
                stage,
                switch: index,
                wire,
            });
            yield frame(
                `Destination bit ${stages - 1 - stage} is ${port}, so leave through port ${port}.`,
                4,
                { source, destination, stage, port },
            );

            const resource = `${stage}-${index}-${port}`;
            const clash = used.has(resource);
            used.add(resource);
            const linkId = `link-${stage}-${index}-${port}`;
            const link = edgeById.get(linkId);
            const switchNode = nodeById.get(`sw-${stage}-${index}`);
            if (clash) {
                conflicts += 1;
                totalConflicts += 1;
                if (link) link.state = "error";
                if (switchNode) switchNode.state = "error";
            } else {
                if (link) link.state = "path";
                if (switchNode) switchNode.state = "active";
            }

            yield frame(
                clash
                    ? `Collision: switch ${index} port ${port} is already in use at stage ${stage}.`
                    : `Use switch ${index} port ${port} at stage ${stage}.`,
                5,
                { source, destination, stage, switch: index, port, clash },
            );

            wire = stage + 1 < stages ? shuffle(2 * index + port) : 2 * index + port;
            yield frame(
                `The packet leaves on wire ${wire}${stage + 1 < stages ? " after the perfect shuffle" : ""}.`,
                6,
                {
                    source,
                    destination,
                    stage,
                    wire,
                },
            );
        }

        const outputNode = nodeById.get(`out-${wire}`);
        if (outputNode) {
            outputNode.state = wire === destination ? "path" : "error";
        }
        results.push([source, destination, conflicts > 0]);
    }

    yield frame(
        `Done: ${results.filter((result) => !result[2]).length} source(s) clear, ${totalConflicts} collision(s) total.`,
        7,
        {
            results: results.map(([source, destination, blocked]) => [
                source,
                destination,
                blocked ? 1 : 0,
            ]),
            conflicts: totalConflicts,
        },
    );
}

const module: AlgorithmModule = {
    id: "omega-network-routing",
    name: "Omega Network Routing",
    category: "graph",
    complexity: { time: "O(N · log N)", space: "O(N · log N)" },
    defaultInput: { ports: 4, permutation: [3, 0, 2, 1] },
    visualType: "graph",
    run,
    pseudocode: [
        "build n stages of N/2 switches with perfect-shuffle links between stages",
        "for each source port with destination d",
        "wire ← source",
        "for stage s ← 0 to n−1",
        "j ← floor(wire/2); b ← destination bit n−1−s",
        "use switch (s, j) with output b; if already taken, the permutation blocks",
        "wire ← shuffle(2j + b)",
        "done: each unblocked source reaches its destination; report collisions",
    ],
    education: {
        intuition:
            "The destination bits act like a routing tag. At each stage the packet spends one tag bit to choose the output port of its switch, then a fixed shuffle redistributes the wires. Because the shuffle is a bijection, only two packets that pick the same switch and port can collide.",
        invariants: [
            "After stage s, the packet has consumed bits n−1 down to n−1−s of the destination.",
            "At every stage each source occupies a distinct wire.",
            "A link is used at most once by each path, so any reuse is a genuine collision.",
        ],
        correctness:
            "Induction on the stage shows the final wire equals the destination: each stage places one destination bit and the shuffle is a permutation that preserves the remaining bits' role. The collision test compares the physical resource (stage, switch, output port), which is exactly what two paths must share to conflict.",
        complexityRationale:
            "There are N sources and log N stages, and each stage does constant work per source, so routing is O(N log N). The network has N ports per stage and O(N log N) links, which is also the storage bound.",
        uses: [
            "Multistage interconnection networks in parallel computers",
            "Photonic and packet switch fabrics",
            "Contrasting blocking with rearrangeable networks",
        ],
        references: [
            "Lawrie, Access and Alignment in an Array Processor, IEEE Transactions on Computers, 1975",
            "Leighton, Introduction to Parallel Algorithms and Architectures, 1992",
        ],
        workedExample:
            "With 4 ports and permutation [3,0,2,1], source 0 goes to destination 3. Stage 0 uses switch 0, port 1, then wire 2. Stage 1 uses switch 1, port 1, then wire 3, the destination. No other source reuses those switch ports.",
    },
};

export default module;
