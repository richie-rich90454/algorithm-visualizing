/**
 * sznajd-opinion-dynamics.ts – Sznajd Opinion Dynamics on a Ring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Sznajd model is a minimal model of opinion spreading. Vertices hold an
 * opinion +1 or −1. Neighboring pairs are examined in a fixed order: when a
 * pair agrees, its two outer neighbors adopt that shared opinion, following
 * the slogan "united we stand, divided we fall". Updates are synchronous, so
 * every persuasion in a round reads the same configuration, and the process
 * stops at a fixed point or after a round limit.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds · V) – each round scans V adjacent pairs
 *   Space: O(V) for the opinions and one update buffer
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Opinion +1 vertices are ORANGE (sorted); −1 vertices are BLUE (visited).
 *   - The agreeing pair being read is YELLOW (active).
 *   - Vertices that change opinion are RED (comparing) in the update frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The configuration can oscillate with period two, so a round limit is
 *     part of the definition.
 *   - Consensus, once reached, is absorbing.
 *   - The update is deterministic for a fixed pair order.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_OPINIONS = [1, 1, -1, -1, 1, 1, -1, -1];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { opinions?: number[]; closed?: boolean; rounds?: number } | null) ?? {};
    const opinions = (task.opinions ?? DEFAULT_OPINIONS).map((value) => (value >= 0 ? 1 : -1));
    const closed = task.closed ?? true;
    const roundLimit = Math.min(100, Math.max(1, Math.floor(task.rounds ?? 10)));
    const n = opinions.length;

    const labels = opinions.map((_value, i) => String(i));
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["0"]);
    const adjacency: Record<string, string[]> = {};
    for (let i = 0; i < n; i += 1) adjacency[String(i)] = [];
    for (let i = 0; i < n; i += 1) {
        if (i + 1 < n) {
            adjacency[String(i)].push(String(i + 1));
            adjacency[String(i + 1)].push(String(i));
        }
        if (closed && n > 2 && i === n - 1) {
            adjacency[String(i)].push("0");
            adjacency["0"].push(String(i));
        }
    }
    const edges = makeGraphEdges(adjacency);

    let current = [...opinions];
    let step = 0;
    let roundsRun = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        pair: [number, number] | null = null,
        changed: number[] = [],
    ): VisualFrame => {
        for (const node of nodes) {
            const index = Number(node.label);
            if (changed.includes(index)) node.state = "comparing";
            else if (pair && (index === pair[0] || index === pair[1])) node.state = "active";
            else if (current[index] === 1) node.state = "sorted";
            else node.state = "visited";
        }
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                opinions: [...current],
                consensus: current.every((value) => value === current[0]),
                ...meta,
            },
        };
    };

    yield snap(
        `Start with opinions [${current.join(", ")}] on ${closed ? "a ring" : "a path"}.`,
        0,
        { round: 0, changed: 0 },
    );
    step += 1;

    for (let round = 1; round <= roundLimit; round += 1) {
        yield snap(`Round ${round}: read the current configuration.`, 1, { round });
        step += 1;

        const next = [...current];
        const changed: number[] = [];
        const persuaded: Array<[number, number, number]> = [];
        for (let i = 0; i < n; i += 1) {
            const j = (i + 1) % n;
            if (!closed && i + 1 >= n) break;
            if (current[i] !== current[j]) continue;
            const left = closed ? (i - 1 + n) % n : i - 1;
            const right = closed ? (i + 2) % n : i + 2;
            if (left >= 0 && left < n) {
                next[left] = current[i];
                persuaded.push([i, j, left]);
            }
            if (right >= 0 && right < n) {
                next[right] = current[i];
                persuaded.push([i, j, right]);
            }
        }
        yield snap(
            `Scan adjacent pairs in order; ${persuaded.length} persuasion(s) are queued.`,
            2,
            {
                round,
                persuasions: persuaded.length,
            },
        );
        step += 1;

        const pairsText = persuaded.map(([i, j, target]) => `${i},${j}→${target}`).join(" ");
        yield snap(
            persuaded.length > 0
                ? `Agreeing pairs persuade their outer neighbors: ${pairsText}.`
                : "No adjacent pair agrees, so no one is persuaded this round.",
            3,
            { round, persuasions: persuaded.length },
            persuaded.length > 0 ? [persuaded[0][0], persuaded[0][1]] : null,
        );
        step += 1;

        for (let i = 0; i < n; i += 1) {
            if (next[i] !== current[i]) changed.push(i);
        }
        current = next;
        roundsRun = round;
        yield snap(
            changed.length > 0
                ? `Apply all adoptions at once; vertices [${changed.join(", ")}] changed.`
                : "Nothing changes, so the configuration is stable.",
            4,
            { round, changed: changed.length },
            null,
            changed,
        );
        step += 1;

        if (changed.length === 0 || round === roundLimit) {
            yield snap(
                changed.length === 0
                    ? "Stop: the configuration no longer changes."
                    : "Stop: the round limit has been reached.",
                5,
                { round },
            );
            step += 1;
            break;
        }
    }

    yield snap(
        `Done after ${roundsRun} round(s): opinions [${current.join(", ")}]${current.every((value) => value === current[0]) ? " (consensus)" : ""}.`,
        6,
        { rounds: roundsRun, consensus: current.every((value) => value === current[0]) },
    );
}

const module: AlgorithmModule = {
    id: "sznajd-opinion-dynamics",
    name: "Sznajd Opinion Dynamics",
    category: "graph",
    complexity: { time: "O(rounds · V)", space: "O(V)" },
    defaultInput: { opinions: DEFAULT_OPINIONS, closed: true, rounds: 10 },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize each vertex with an opinion +1 or −1",
        "for each round:",
        "scan adjacent pairs in a fixed order",
        "if a pair agrees, its two outer neighbors adopt that opinion",
        "apply all adoptions at once (synchronous update)",
        "stop when nothing changes or the round limit is reached",
        "done: final opinions and whether consensus was reached",
    ],
    education: {
        intuition:
            "People often adopt an opinion when they see a united neighboring pair. The Sznajd rule captures exactly that: an agreeing pair radiates its opinion outward, while a disagreeing pair radiates nothing. On a ring this simple local rule produces either consensus, frozen patches, or a two-cycle.",
        invariants: [
            "Every opinion stays in {+1, −1}; no new values are introduced.",
            "All persuasions in one round read the same configuration, so the update is a deterministic function of the previous round.",
            "Once all vertices agree, every later configuration is identical.",
        ],
        correctness:
            "The update is defined by two nested scans: an outer loop over rounds and an inner loop over adjacent pairs of the current configuration. Because the inner loop writes into a separate buffer, the result is exactly the synchronous Sznajd rule. The process is halted when the configuration repeats unchanged or the round bound is hit, so termination is guaranteed even when the configuration oscillates.",
        complexityRationale:
            "Each round examines V pairs and performs O(1) work per pair, and there are at most the round limit of them. The opinions and the update buffer are two arrays of length V.",
        uses: [
            "Modeling opinion spreading and consensus formation in social networks",
            "Studying phase transitions in agent-based models",
            "Teaching synchronous versus asynchronous cellular updates",
        ],
        references: [
            "Sznajd-Weron and Sznajd, 'Opinion Evolution in Closed Community', International Journal of Modern Physics C (2000)",
            "Stauffer, 'Monte Carlo Simulations of Sznajd Models', Journal of Artificial Societies and Social Simulation (2002)",
            "Galam, Sociophysics: A Physicist's Modeling of Psycho-political Phenomena (2012)",
        ],
        workedExample:
            "On an 8-ring with opinions +,+,-,-,+,+,-,-, the agreeing pairs (0,1), (2,3), (4,5), (6,7) persuade their outer neighbors simultaneously. Pair (0,1) sets vertex 7 and vertex 2 to +, pair (2,3) sets vertices 1 and 4 to −, and so on. The next configuration is the pointwise result of applying all four persuasions in the fixed pair order.",
    },
};

export default module;
