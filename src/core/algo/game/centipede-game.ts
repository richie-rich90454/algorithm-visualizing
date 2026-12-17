/**
 * centipede-game.ts - Centipede Game (Backward Induction)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two players alternately decide whether to take a growing pot or pass it on.
 * Taking ends the game with a fixed split of the current pot; passing grows
 * the pot and hands the decision to the other player. Because the game is
 * finite and has perfect information, backward induction gives a unique
 * subgame-perfect equilibrium: solve the last node first, then each earlier
 * node compares taking now against the equilibrium payoff of passing. The
 * famous paradox is that the equilibrium can prescribe taking immediately
 * even though mutual passing would pay both players more.
 *
 * The demo uses a pot that triples each step and take payoffs of the pot for
 * the taker and half the pot for the other player. It enforces at most eight
 * decision nodes, so the numbers stay small.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(length) backward induction over the path
 *   Space: O(length) for the payoff vectors and actions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is a table with columns depth, player, pot, take, pass,
 *     equilibrium value, and chosen action.
 *   - The node being solved is yellow; solved rows keep their values.
 *   - The final frame is green and reports the equilibrium path.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const COLUMNS = 7;

function makeCells(
    length: number,
    pots: number[],
    takePayoffs: Array<number | null>,
    passPayoffs: Array<number | null>,
    values: Array<number | null>,
    actions: string[],
    active: number,
    finalState: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let d = 0; d < length; d += 1) {
        const row = [
            String(d),
            `P${d % 2}`,
            String(pots[d] ?? 0),
            takePayoffs[d] === null || takePayoffs[d] === undefined
                ? "-"
                : (takePayoffs[d] as number).toFixed(1),
            passPayoffs[d] === null || passPayoffs[d] === undefined
                ? "-"
                : (passPayoffs[d] as number).toFixed(1),
            values[d] === null || values[d] === undefined ? "-" : (values[d] as number).toFixed(1),
            actions[d] ?? "-",
        ];
        for (let col = 0; col < COLUMNS; col += 1) {
            let state: EntityState = "idle";
            if (finalState) state = "sorted";
            else if (d === active) state = "comparing";
            else if (actions[d] !== undefined) state = "visited";
            entities.push({
                id: `cell-${d}-${col}`,
                type: "cell",
                label: row[col] ?? "",
                value: row[col] ?? "",
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: d, col, depth: d, role: col },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { length?: number } | null) ?? {};
    const length = Math.max(1, Math.min(8, Math.floor(Number(task.length ?? 6)) || 6));

    const pots = Array.from({ length }, (_, d) => 2 * 3 ** d);
    const takePayoffs: Array<number | null> = new Array<number | null>(length).fill(null);
    const passPayoffs: Array<number | null> = new Array<number | null>(length).fill(null);
    const values: Array<number | null> = new Array<number | null>(length).fill(null);
    const valueVectors: Array<[number, number] | null> = new Array<[number, number] | null>(
        length,
    ).fill(null);
    const actions: string[] = new Array<string>(length).fill("");

    let step = 0;
    const emit = (
        description: string,
        codeLine: number,
        active: number,
        finalState: boolean,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(
                length,
                pots,
                takePayoffs,
                passPayoffs,
                values,
                actions,
                active,
                finalState,
            ),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "grid",
            meta: {
                length,
                rows: length,
                cols: COLUMNS,
                pots: [...pots],
                takePayoffs: [...takePayoffs],
                passPayoffs: [...passPayoffs],
                values: [...values],
                actions: [...actions],
                rootValue: valueVectors[0] ? [...valueVectors[0]!] : null,
                path: [],
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Centipede game with ${length} decision node(s); the pot triples after each pass.`,
        0,
        -1,
        false,
    );

    for (let d = length - 1; d >= 0; d -= 1) {
        const player = d % 2;
        const pot = pots[d] as number;
        yield emit(
            d === length - 1
                ? `Node ${d} is the last node (P${player}), where taking the pot ${pot} is forced.`
                : `Node ${d} (P${player}, pot ${pot}): solve it now that every later node is solved.`,
            d === length - 1 ? 1 : 2,
            d,
            false,
        );

        const take: [number, number] = [0, 0];
        take[player] = pot;
        take[player === 0 ? 1 : 0] = pot / 2;
        takePayoffs[d] = take[player] as number;

        let pass: [number, number] | null = null;
        if (d + 1 < length) {
            pass = valueVectors[d + 1] as [number, number];
            passPayoffs[d] = pass[player] as number;
        }

        yield emit(
            `Node ${d}: take pays ${(take[player] as number).toFixed(1)}, pass pays ${pass ? (pass[player] as number).toFixed(1) : "nothing (last node)"}.`,
            3,
            d,
            false,
        );

        if (pass !== null && (pass[player] as number) > (take[player] as number)) {
            valueVectors[d] = [pass[0], pass[1]];
            values[d] = pass[player] as number;
            actions[d] = "pass";
        } else {
            valueVectors[d] = [take[0], take[1]];
            values[d] = take[player] as number;
            actions[d] = "take";
        }

        yield emit(
            `Node ${d}: the player picks ${actions[d]} for a payoff of ${(values[d] as number).toFixed(1)}.`,
            4,
            d,
            false,
        );
    }

    const path: number[] = [];
    let node = 0;
    while (node < length) {
        path.push(node);
        if (actions[node] === "pass" && node + 1 < length) node += 1;
        else break;
    }

    const final: VisualFrame = {
        stepNumber: step,
        entities: makeCells(length, pots, takePayoffs, passPayoffs, values, actions, -1, true),
        edges: [],
        description: `Done: backward induction gives root value ${(valueVectors[0] as [number, number]).map((v) => v.toFixed(1)).join(", ")}; equilibrium path ${path.map((d) => `N${d}`).join(" -> ")} ends with ${actions[path[path.length - 1] as number]}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            length,
            rows: length,
            cols: COLUMNS,
            pots: [...pots],
            takePayoffs: [...takePayoffs],
            passPayoffs: [...passPayoffs],
            values: [...values],
            actions: [...actions],
            rootValue: [...(valueVectors[0] as [number, number])],
            path,
        },
    };
    yield final;
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Work backward from the end of the game. At the last node the player must take, so the payoff there is known. One node earlier, the player compares taking now with passing and receiving the already-solved continuation payoff; she picks the better one. Repeating this to the root gives a plan that is optimal at every decision point, which is exactly a subgame-perfect equilibrium.",
        invariants: [
            "When node d is processed, every node after d has a finalized equilibrium payoff.",
            "The value stored at d is the payoff the player to move can guarantee by playing optimally from d onward.",
            "The recorded action maximizes the moving player's payoff given the solved continuation.",
        ],
        correctness:
            "Backward induction is justified by the one-deviation principle on a finite perfect-information game. At the last node the choice is forced. Suppose the values at all successors are equilibrium payoffs; then the player at d faces a finite choice between taking and passing, and choosing the larger payoff is optimal. Since the game is acyclic and finite, this recursion terminates and the resulting strategy profile is a Nash equilibrium in every subgame, that is, subgame perfect.",
        complexityRationale:
            "The game tree has up to 2^length leaves, but backward induction solves it with one comparison per decision node because the continuation value summarizes the entire subtree, so the demo costs O(length) time and O(length) space.",
        uses: [
            "Teaching the tension between individual rationality and cooperation",
            "Analyzing sequential bargaining and alternating-offer negotiations",
            "Benchmarking equilibrium solvers in finite extensive-form games",
        ],
        references: [
            "Rosenthal, Games of Perfect Information, Predatory Pricing and the Chain-Store Paradox, 1981",
            "Osborne and Rubinstein, A Course in Game Theory, extensive-form games",
        ],
        workedExample:
            "With two nodes the pot starts at 2. At node 1 the last player takes 6, leaving the first player 3. At node 0 the first player compares taking 2 with passing to get 3, so she passes. With more nodes the pattern can alternate, and the table shows exactly where passing beats taking.",
    },
    id: "centipede-game",
    name: "Centipede Game (Backward Induction)",
    category: "game",
    complexity: { time: "O(length)", space: "O(length)" },
    defaultInput: { length: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the pot schedule and the number of decision nodes",
        "start at the last node, where taking is forced",
        "for each earlier node from the end backward",
        "compute the take payoff and read the pass successor value",
        "the player chooses whichever gives her the larger payoff and records it",
        "done: follow the actions from the root for the subgame-perfect path",
    ],
};

export default module;
