/**
 * deegan-packel-index.ts - Deegan-Packel Power Index
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A weighted voting game gives each player a number of votes and needs a
 * quota to pass a motion. The Deegan-Packel index assumes that only minimal
 * winning coalitions form: a coalition wins, but dropping any member makes it
 * lose. Every minimal winning coalition is equally likely, and it splits one
 * unit of payoff evenly among its members. A player's index is that player's
 * expected share, normalized so the indices sum to one. Unlike the Banzhaf
 * index, which counts every swing, or the Shapley-Shubik index, which counts
 * orderings, this index rewards small decisive coalitions.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n * n) to test every coalition of n players
 *   Space: O(n) for the running shares
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row zero shows each player's voting weight.
 *   - Row one shows whether a player belongs to the coalition under test.
 *   - Row two shows each player's accumulated raw share.
 *   - Members of the current coalition are yellow; members of a recorded
 *     minimal winning coalition are green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface IndexInput {
    weights?: number[];
    quota?: number;
}

function makeCells(
    weights: number[],
    members: boolean[],
    raw: number[],
    minimalMask: number[],
    currentMask: number,
    active: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < weights.length; i += 1) {
        const inCoalition = members[i] === true;
        const isMinimal = minimalMask.includes(currentMask) && inCoalition;
        let state: EntityState = "idle";
        if (isMinimal) {
            state = "sorted";
        } else if (active && inCoalition) {
            state = "comparing";
        }
        entities.push({
            id: `cell-0-${i}`,
            type: "cell",
            label: `w${i}=${weights[i]}`,
            value: weights[i] ?? 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: i, weight: weights[i] ?? 0 },
        });
        entities.push({
            id: `cell-1-${i}`,
            type: "cell",
            label: `${i}:${inCoalition ? 1 : 0}`,
            value: inCoalition ? 1 : 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: i, member: inCoalition ? 1 : 0 },
        });
        entities.push({
            id: `cell-2-${i}`,
            type: "cell",
            label: `s${i}=${(raw[i] ?? 0).toFixed(3)}`,
            value: raw[i] ?? 0,
            state: (raw[i] ?? 0) > 0 ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 2, col: i, share: raw[i] ?? 0 },
        });
    }
    return entities;
}

/** The Deegan-Packel generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as IndexInput | null) ?? {};
    const rawWeights =
        Array.isArray(task.weights) && task.weights.length > 0
            ? task.weights.slice(0, 6).map((weight) => Math.max(0, Math.floor(Number(weight) || 0)))
            : [2, 1, 1, 1];
    const weights = rawWeights;
    const n = weights.length;
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    const quota = Math.max(1, Math.floor(Number(task.quota ?? 3)) || 3);

    const raw = new Array<number>(n).fill(0);
    const minimal: number[] = [];
    let mask = 0;
    let members = new Array<boolean>(n).fill(false);
    let step = 0;

    const emit = (description: string, codeLine: number, active: boolean) => ({
        stepNumber: step++,
        entities: makeCells(weights, members, raw, minimal, mask, active),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid" as const,
        meta: {
            rows: 3,
            cols: n,
            mask,
            quota,
            totalWeight,
            mwcCount: minimal.length,
            raw: [...raw],
            indices:
                minimal.length === 0
                    ? raw.map(() => 0)
                    : raw.map((share) => share / minimal.length),
        },
    });

    yield emit(
        `Deegan-Packel index for weights [${weights.join(", ")}] and quota ${quota}.`,
        0,
        false,
    );
    yield emit("No minimal winning coalition has been recorded yet.", 1, false);

    for (mask = 1; mask < 2 ** n; mask += 1) {
        members = Array.from({ length: n }, (_, i) => ((mask >> i) & 1) === 1);
        const total = weights.reduce((sum, weight, i) => sum + (members[i] ? weight : 0), 0);
        yield emit(
            `Coalition ${mask.toString(2).padStart(n, "0")} has total weight ${total}.`,
            2,
            true,
        );

        if (total < quota) {
            continue;
        }
        yield emit(
            `Total ${total} reaches the quota ${quota}, so the coalition is winning.`,
            3,
            true,
        );

        const removals = members.map((_, i) => (members[i] ? total - (weights[i] ?? 0) : total));
        const isMinimal = members.every((member, i) => !member || (removals[i] ?? 0) < quota);
        yield emit(
            `Removing each member gives [${removals.join(", ")}]; the coalition is ${isMinimal ? "minimal" : "not minimal"}.`,
            4,
            true,
        );
        if (!isMinimal) {
            continue;
        }

        minimal.push(mask);
        yield emit(
            `Record minimal coalition ${mask.toString(2).padStart(n, "0")} of size ${members.filter(Boolean).length}.`,
            5,
            true,
        );

        const size = members.filter(Boolean).length;
        for (let i = 0; i < n; i += 1) {
            if (members[i]) {
                raw[i] = (raw[i] ?? 0) + 1 / size;
            }
        }
        yield emit(
            `Split one unit equally among the ${size} member(s); raw shares are now [${raw.map((share) => share.toFixed(3)).join(", ")}].`,
            6,
            true,
        );
    }

    const indices =
        minimal.length === 0 ? raw.map(() => 0) : raw.map((share) => share / minimal.length);
    yield emit(
        `${minimal.length} minimal winning coalition(s); normalized indices [${indices.map((value) => value.toFixed(4)).join(", ")}].`,
        7,
        false,
    );
}

/** The Deegan-Packel index module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Only coalitions that are winning and have no spare members are treated as realistic: if a coalition can lose a member and still pass a motion, that member has no bargaining power inside it. The index gives each such coalition the same chance and lets its members split the prize equally. A player who sits in many small decisive coalitions therefore scores higher than one who only appears in large ones.",
        invariants: [
            "Every recorded coalition is winning and every proper subset of it is losing.",
            "A player's raw share is the sum over its minimal coalitions of one divided by the coalition size.",
            "The normalized indices sum to one whenever at least one minimal winning coalition exists.",
        ],
        correctness:
            "A coalition is minimal winning exactly when its weight is at least the quota and removing any single member drops it below the quota; because weights are non-negative, removing more than one member can only reduce the total further, so checking single removals is sufficient. Every minimal coalition contributes a total of one to the raw shares because the members split one unit. Dividing by the number of minimal coalitions turns the sum of contributions into an expectation under the uniform distribution over minimal coalitions, so the normalized indices are exactly the expected shares and sum to one.",
        complexityRationale:
            "There are 2^n minus one nonempty coalitions, and each one costs O(n) to total and test, so the enumeration is O(2^n * n). The running shares and the current coalition use O(n) memory; the list of minimal coalitions is O(2^n) in the worst case but is reported only through its count and shares.",
        uses: [
            "Measuring voting power in weighted committees and shareholder votes",
            "Comparing indices that reward decisive small coalitions against Banzhaf and Shapley-Shubik",
            "Teaching cooperative game theory and coalition formation",
        ],
        references: [
            "Deegan and Packel, A New Index of Power for Simple n-Person Games, 1978",
            "Taylor and Zwicker, Simple Games: Desirability Relations, Trading, and Pseudoweightings, 1999",
        ],
        workedExample:
            "With weights 2, 1, 1, 1 and quota 3 the minimal winning coalitions are the three pairs containing the weight-2 player and the triple of weight-1 players. There are four in total. The weight-2 player earns three halves of a unit, and each weight-1 player earns one half plus one third. Dividing by four gives 0.375 for the large player and about 0.208 for each small player, and the four indices sum to one.",
    },
    id: "deegan-packel-index",
    name: "Deegan-Packel Power Index",
    category: "game",
    complexity: { time: "O(2^n * n)", space: "O(n)" },
    defaultInput: { weights: [2, 1, 1, 1], quota: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the player weights and the quota",
        "start with no minimal winning coalitions",
        "for each nonempty coalition of players",
        "if its total weight reaches the quota it is winning",
        "if removing any member drops below the quota it is minimal",
        "record the coalition and its size",
        "distribute one equal share of the coalition to each member",
        "done: report the normalized Deegan-Packel indices",
    ],
};

export default module;
