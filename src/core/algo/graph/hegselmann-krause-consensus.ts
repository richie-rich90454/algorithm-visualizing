/**
 * hegselmann-krause-consensus.ts - Hegselmann-Krause Bounded Confidence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Agents hold opinions on the real line and only listen to agents they already
 * agree with: two agents interact when their opinions differ by at most the
 * confidence radius epsilon. In each synchronous round an agent replaces its
 * opinion by the average of itself and every agent inside its confidence
 * window. Unlike DeGroot averaging on a fixed graph, the interaction graph is
 * rebuilt from the current opinions, so distant groups stop influencing each
 * other and the population can fragment into several clusters instead of
 * reaching one consensus.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R * N^2) for R rounds over N agents
 *   Space: O(N^2) for the confidence graph and the opinion buffers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Confidence edges appear between agents whose opinions differ by <= ε.
 *   - Agents that move in a round are YELLOW (comparing); stable agents are
 *     GREEN (sorted); separated components are ORANGE (visited).
 *   - meta reports the opinions, the largest change, and the final clusters.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface ConfidenceInput {
    opinions?: number[];
    confidence?: number;
    maxSteps?: number;
}

const DEFAULT_OPINIONS = [0, 2, 4, 6, 8, 10];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ConfidenceInput | null) ?? {};
    const raw =
        Array.isArray(task.opinions) && task.opinions.length > 0 ? task.opinions : DEFAULT_OPINIONS;
    const opinions = raw
        .filter((value) => Number.isFinite(Number(value)))
        .map((value) => Number(value));
    const confidence = Math.max(0, Number(task.confidence ?? 3));
    const maxSteps = Math.max(1, Math.min(60, Math.floor(Number(task.maxSteps ?? 30)) || 30));
    const labels = opinions.map((_, i) => String.fromCharCode(65 + (i % 26)));
    const nodes = makeGraphNodes(labels);

    const edgesFor = (values: number[]): Array<[number, number]> => {
        const pairs: Array<[number, number]> = [];
        for (let i = 0; i < values.length; i += 1) {
            for (let j = i + 1; j < values.length; j += 1) {
                if (Math.abs((values[i] as number) - (values[j] as number)) <= confidence + 1e-12) {
                    pairs.push([i, j]);
                }
            }
        }
        return pairs;
    };
    const clustersOf = (values: number[]): number[][] => {
        const order = values
            .map((value, index) => ({ value, index }))
            .sort((a, b) => a.value - b.value);
        const clusters: number[][] = [];
        let current: number[] = [];
        let previous: number | null = null;
        for (const entry of order) {
            if (previous !== null && entry.value - previous > confidence + 1e-12) {
                clusters.push(current);
                current = [];
            }
            current.push(entry.index);
            previous = entry.value;
        }
        if (current.length > 0) {
            clusters.push(current);
        }
        return clusters;
    };

    let step = 0;
    const frame = (
        description: string,
        line: number,
        values: number[],
        round: number,
        maxChange: number,
        next: number[] | null,
    ): VisualFrame => {
        const pairs = edgesFor(values);
        const members = new Map<number, number>();
        pairs.forEach(([a, b]) => {
            members.set(a, (members.get(a) ?? 0) + 1);
            members.set(b, (members.get(b) ?? 0) + 1);
        });
        const entities = nodes.map((node, i) => {
            const changed =
                next !== null && Math.abs((next[i] as number) - (values[i] as number)) > 1e-12;
            let state: EntityState = "unvisited";
            if (line === 5) state = "sorted";
            else if (changed) state = "comparing";
            else if ((members.get(i) ?? 0) > 0) state = "visited";
            else state = "idle";
            return {
                ...node,
                label: `${labels[i]} = ${(values[i] as number).toFixed(3)}`,
                state,
                metadata: {
                    ...node.metadata,
                    opinion: values[i] as number,
                    degree: members.get(i) ?? 0,
                },
            };
        });
        const visualEdges = pairs.map(([a, b]) => ({
            id: `edge-${labels[a]}-${labels[b]}`,
            sourceId: `node-${labels[a]}`,
            targetId: `node-${labels[b]}`,
            label: "",
            state: "idle" as EntityState,
            directed: false,
        }));
        return {
            stepNumber: step,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                round,
                maxChange,
                opinions: Object.fromEntries(
                    labels.map((label, i) => [label, values[i] as number]),
                ) as MetaValue,
                next: next
                    ? (Object.fromEntries(
                          labels.map((label, i) => [label, next[i] as number]),
                      ) as MetaValue)
                    : null,
                clusters: clustersOf(values) as MetaValue,
                clusterCount: clustersOf(values).length,
            },
        };
    };

    yield frame(
        `Start with ${opinions.length} agents, confidence radius ${confidence}, and opinions [${opinions.join(", ")}].`,
        0,
        opinions,
        0,
        0,
        null,
    );
    step += 1;

    let current = [...opinions];
    let round = 0;
    let maxChange = Infinity;
    while (round < maxSteps) {
        round += 1;
        yield frame(
            `Round ${round}: rebuild the interaction graph.`,
            1,
            current,
            round,
            maxChange,
            null,
        );
        step += 1;

        const pairs = edgesFor(current);
        yield frame(
            `Connect the ${pairs.length} pair(s) whose opinions differ by at most ${confidence}.`,
            2,
            current,
            round,
            maxChange,
            null,
        );
        step += 1;

        const next = current.map((value, i) => {
            const members = [i];
            for (let j = 0; j < current.length; j += 1) {
                if (j !== i && Math.abs((current[j] as number) - value) <= confidence + 1e-12) {
                    members.push(j);
                }
            }
            const total = members.reduce((sum, j) => sum + (current[j] as number), 0);
            return total / members.length;
        });
        yield frame(
            "Each agent averages itself with the agents inside its confidence window.",
            3,
            current,
            round,
            maxChange,
            next,
        );
        step += 1;

        maxChange = Math.max(
            0,
            ...next.map((value, i) => Math.abs(value - (current[i] as number))),
        );
        current = next;
        yield frame(
            `Apply every average at once; largest change ${maxChange.toExponential(2)}.`,
            4,
            current,
            round,
            maxChange,
            null,
        );
        step += 1;

        if (maxChange < 1e-9) {
            break;
        }
    }

    const clusters = clustersOf(current);
    yield frame(
        `Done after ${round} round(s): ${clusters.length} cluster(s) at [${clusters
            .map((cluster) => cluster.map((i) => current[i]!.toFixed(3)).join(" / "))
            .join("], [")}].`,
        5,
        current,
        round,
        maxChange,
        null,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "People only update from people they already find plausible. With a bounded confidence radius, a moderate agent ignores an extreme one no matter how loud it is. Averaging inside each confidence window pulls nearby opinions together, which can split the population into stable groups separated by gaps wider than the radius.",
        invariants: [
            "Every opinion stays inside the initial minimum and maximum.",
            "An agent averages a set that always contains itself, so the new value lies inside that set's range.",
            "Confidence windows only shrink in the long run, so separated clusters never re-merge.",
        ],
        correctness:
            "Each round is a convex combination of current opinions, hence the global range never widens. The largest change decreases to zero or the round limit is reached, and at a fixed point every agent equals the average of its confidence window, which is exactly a stable cluster configuration. Clusters are separated by gaps larger than epsilon, so no agent in one cluster has another cluster inside its window.",
        complexityRationale:
            "One round rebuilds the confidence graph by testing all N^2 pairs and averages each window by another scan, for O(N^2). R rounds give O(R * N^2) time, and storing the pair list and two opinion buffers uses O(N^2) space in the worst case.",
        uses: [
            "Modeling opinion clustering with bounded confidence",
            "Studying polarization and consensus formation in social groups",
            "Clustering one-dimensional data by local averaging",
        ],
        references: [
            "Hegselmann and Krause, Opinion dynamics and bounded confidence models, analysis, and simulation, 2002",
            "Lorenz, Consensus strikes back in the Hegselmann-Krause model, 2005",
        ],
        workedExample:
            "With opinions 0, 1, 2 and radius 5, everyone sees everyone, so one round sends all three to 1 and the process stops at a single cluster. With opinions 0 and 10 and radius 1, the gap exceeds the radius, no edges form, and the two agents stay as two clusters forever.",
    },
    id: "hegselmann-krause-consensus",
    name: "Hegselmann-Krause Consensus",
    category: "graph",
    complexity: { time: "O(R * N^2)", space: "O(N^2)" },
    defaultInput: { opinions: DEFAULT_OPINIONS, confidence: 3, maxSteps: 30 },
    visualType: "graph",
    run,
    pseudocode: [
        "read the initial opinions and the confidence radius ε",
        "repeat until no opinion changes",
        "connect two agents when their opinions differ by at most ε",
        "each agent averages the opinions of itself and its neighbors",
        "replace every opinion simultaneously",
        "done: report the final clusters",
    ],
};

export default module;
