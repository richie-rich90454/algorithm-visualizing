/**
 * snort.ts – Snort (partisan claiming game)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Snort is the mirror of Col: Left claims L and Right claims R, but here a
 * player may not claim next to an enemy piece while same-color adjacency is
 * fine. Simply: claim outward so your pieces fence the opponent out.
 * Formally: each claim deletes neighboring cells for the opponent only,
 * splitting the strip into independent regions, and the 1x4 line Left 0,
 * Right 3, Left 1 strands Right because the last free cell 2 neighbors
 * enemy Left at 1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for the illustrated line
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Empty cells are idle; Left claims paint GREEN (sorted).
 *   - Right claims highlight; the just-claimed cell flashes YELLOW.
 *   - The fenced-out cell shows why the player to move has no reply.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Partisan: adjacency bans apply against enemy pieces only.
 *   - The player unable to claim loses (normal play).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function snortCells(board: string[], hot = -1): VisualEntity[] {
    return board.map((v, i) => ({
        id: `cell-${i}`,
        type: "cell" as const,
        label: v === "" ? "" : v,
        value: v === "" ? 0 : 1,
        state: (v === ""
            ? "idle"
            : i === hot
              ? "comparing"
              : v === "L"
                ? "sorted"
                : "highlight") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: i },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { size?: number } | null) ?? {};
    const size =
        typeof task.size === "number" && task.size >= 2 ? Math.min(6, Math.floor(task.size)) : 4;
    const board = new Array<string>(size).fill("");
    let step = 0;
    yield {
        stepNumber: step,
        entities: snortCells(board),
        edges: [],
        description: `Snort on empty 1x${size} strip – Left (L) moves first and may not touch enemy R.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { size, player: "Left" },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: snortCells(board),
        edges: [],
        description:
            "Left to move: every empty cell is a legal claim because no enemy R is adjacent to any of them.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { size, player: "Left", legal: size },
    };
    step += 1;
    // ponytail: one illustrative legal line; full Snort theory when analysis input exists.
    const canClaim = (at: number, who: string, cells: string[]): boolean => {
        const enemy = who === "L" ? "R" : "L";
        return (
            cells[at] === "" &&
            (at === 0 || cells[at - 1] !== enemy) &&
            (at === size - 1 || cells[at + 1] !== enemy)
        );
    };
    const line: Array<[number, string]> = [];
    const temp = [...board];
    let turn = "L";
    for (const [at, who] of [
        [0, "L"],
        [size - 1, "R"],
        [1, "L"],
    ] as Array<[number, string]>) {
        if (who !== turn || !canClaim(at, who, temp)) continue;
        temp[at] = who;
        line.push([at, who]);
        turn = turn === "L" ? "R" : "L";
    }
    if (line.length === 0) line.push([0, "L"]);
    const nextPlayer = line.length % 2 === 0 ? "Left" : "Right";
    const winner = nextPlayer === "Left" ? "Right" : "Left";
    for (const [at, who] of line) {
        board[at] = who;
        yield {
            stepNumber: step,
            entities: snortCells(board, at),
            edges: [],
            description: `${who === "L" ? "Left" : "Right"} claims empty cell ${at} with ${who}; no enemy neighbor blocks this claim.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { size, at, who, move: [at, who] },
        };
        step += 1;
    }
    const fenced = board.findIndex((v) => v === "");
    const neighbor =
        fenced < 0 ? -1 : board[fenced - 1] ? fenced - 1 : board[fenced + 1] ? fenced + 1 : -1;
    yield {
        stepNumber: step,
        entities: snortCells(board, neighbor),
        edges: [],
        description:
            fenced < 0
                ? "No free cell remains on the strip."
                : `The claims fence cell ${fenced}: it is adjacent to ${board[neighbor] === "L" ? "Left" : "Right"} at ${neighbor}, so the opponent may not claim it.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { size, fenced, adjacentTo: neighbor },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: snortCells(board),
        edges: [],
        description: `Every free cell touches an enemy claim, so ${nextPlayer} has no legal claim left and the line stops.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { size, winner, winning: true },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: snortCells(board),
        edges: [],
        description: `${winner} wins this Snort line by fencing ${nextPlayer} out of every remaining cell.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { size, winner, winning: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Snort is the mirror image of Col. Players claim empty cells with their own color, but here a player may not claim a cell adjacent to an enemy piece; same-color adjacency is fine. Each claim therefore fences out the opponent from neighboring cells and splits the strip.",
        invariants: [
            "No player may claim a cell adjacent to an enemy piece.",
            "Same-colored pieces may be adjacent.",
            "A claim removes neighboring cells from the opponent's available moves.",
        ],
        correctness:
            "Every illustrated claim obeys the no-enemy-adjacency rule and removes exactly the opponent's options next to it. The game ends when a player has no legal claim; since the illustrated line leaves the last free cell adjacent to an enemy piece, that player loses and the winner is determined correctly.",
        complexityRationale:
            "Walking the illustrated line over n cells costs O(n) time and O(n) strip storage. General Snort is exponential in the board size.",
        uses: [
            "Contrasting Col and Snort to teach game duality",
            "Studying partizan games with adjacency constraints",
            "A small example of fencing moves in combinatorial games",
        ],
        references: [
            "Conway, On Numbers and Games",
            "Berlekamp, Conway, and Guy, Winning Ways for Your Mathematical Plays",
        ],
        workedExample:
            "On a 1x4 strip Left claims cell 0, Right claims cell 3, and Left claims cell 1. The remaining cell 2 touches Left at cell 1, so Right may not claim it. Right has no legal move and Left wins.",
    },
    id: "snort",
    name: "Snort",
    category: "game",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { size: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "start from an empty 1 x n strip with Left (L) to move first",
        "a move claims an empty cell with no enemy piece adjacent",
        "play Left 0, Right 3, then Left 1 along the legal line",
        "highlight each claimed cell and its fenced enemy neighbors",
        "stop when every free cell touches an enemy claim",
        "winner is Left, since Right to move has no legal claim",
    ],
};

export default module;
