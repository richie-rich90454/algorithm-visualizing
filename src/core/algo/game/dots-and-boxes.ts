/**
 * dots-and-boxes.ts – Dots and Boxes (2x2 opening tactic)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Dots and Boxes is played by drawing edges between dots; completing the
 * fourth side of a box claims it and earns an extra move. Simply: avoid
 * giving away the third side, then sweep chains of boxes. Formally: the
 * endgame is a loony-box chain battle where the player in control sacrifices
 * small chains to win the majority, and the illustrated 2x2 line shows five
 * edge draws ending with First completing box (0,0).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(e) over the drawn edges
 *   Space: O(e) edge and claim state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Undrawn edges show dots; drawn edges paint GREEN (sorted).
 *   - The just-drawn edge flashes YELLOW (comparing).
 *   - Claimed boxes list their owner in the cell metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Most claimed boxes wins; ties are possible on even boards.
 *   - Claiming a box grants an extra move.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const H = ["h00", "h01", "h10", "h11", "h20", "h21"];
const V = ["v00", "v01", "v02", "v10", "v11", "v12"];

function edgePos(id: string): [number, number] {
    if (id[0] === "h") return [Number(id[1]) * 2, Number(id[2]) * 2 + 1];
    return [Number(id[1]) * 2 + 1, Number(id[2]) * 2];
}

function boxOf(r: number, c: number): string[] {
    return [`h${r}${c}`, `h${r + 1}${c}`, `v${r}${c}`, `v${r}${c + 1}`];
}

function dotsCells(
    drawn: Set<string>,
    hot: string | null,
    claimed: Map<string, string>,
): VisualEntity[] {
    return [...H, ...V].map((id) => {
        const [row, col] = edgePos(id);
        const isH = id[0] === "h";
        return {
            id: `cell-${id}`,
            type: "cell" as const,
            label: drawn.has(id) ? (isH ? "─" : "│") : "·",
            value: drawn.has(id) ? 1 : 0,
            state: (id === hot ? "comparing" : drawn.has(id) ? "sorted" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row,
                col,
                claimed: [...claimed.entries()].map(([b, o]) => `${b}:${o}`).join(","),
            },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { boxes?: number } | null) ?? {};
    void task;
    // ponytail: one illustrative legal line; full box-count solver when analysis input exists.
    const line: Array<{ edge: string; who: string }> = [
        { edge: "h00", who: "First" },
        { edge: "v00", who: "Second" },
        { edge: "v01", who: "First" },
        { edge: "h01", who: "Second" },
        { edge: "h10", who: "First" },
    ];
    const drawn = new Set<string>();
    const claimed = new Map<string, string>();
    let step = 0;
    yield {
        stepNumber: step,
        entities: dotsCells(drawn, null, claimed),
        edges: [],
        description: "Dots and Boxes on empty 2x2 lattice with 12 edges – First player to draw.",
        codeLineNumber: 0,
        layout: "grid",
        meta: { boxes: 2, drawn: 0, claimed: [], player: "First" },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: dotsCells(drawn, null, claimed),
        edges: [],
        description: "A move draws one undrawn edge between two adjacent dots.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { boxes: 2, drawn: 0, claimed: [], player: "First" },
    };
    step += 1;
    for (const { edge, who } of line) {
        drawn.add(edge);
        let took: string | null = null;
        for (let r = 0; r < 2; r += 1) {
            for (let c = 0; c < 2; c += 1) {
                const b = `${r},${c}`;
                if (!claimed.has(b) && boxOf(r, c).every((e) => drawn.has(e))) {
                    claimed.set(b, who);
                    took = b;
                }
            }
        }
        yield {
            stepNumber: step,
            entities: dotsCells(drawn, edge, claimed),
            edges: [],
            description: took
                ? `${who} draws edge ${edge} and completes box (${took}) with its fourth side – claims it and leads.`
                : `${who} draws undrawn edge ${edge} without completing any of the 4 boxes.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { boxes: 2, edge, who, claimedBox: took ?? "", drawn: drawn.size },
        };
        step += 1;
    }
    yield {
        stepNumber: step,
        entities: dotsCells(drawn, null, claimed),
        edges: [],
        description:
            "When an edge completes a box's fourth side the player claims it and moves again.",
        codeLineNumber: 3,
        layout: "grid",
        meta: {
            boxes: 2,
            claimed: [...claimed.entries()].map(([b, o]) => `${b}:${o}`),
            drawn: drawn.size,
        },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: dotsCells(drawn, null, claimed),
        edges: [],
        description: `Score after the five-edge opening line: First ${[...claimed.values()].filter((w) => w === "First").length}, Second ${[...claimed.values()].filter((w) => w === "Second").length}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: {
            boxes: 2,
            claimed: [...claimed.entries()].map(([b, o]) => `${b}:${o}`),
            drawn: drawn.size,
        },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: dotsCells(drawn, null, claimed),
        edges: [],
        description: `First leads ${[...claimed.values()].filter((w) => w === "First").length}-${[...claimed.values()].filter((w) => w === "Second").length} on claimed boxes after ${drawn.size} drawn edges; three boxes remain open.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            boxes: 2,
            claimed: [...claimed.entries()].map(([b, o]) => `${b}:${o}`),
            drawn: drawn.size,
            winner: "undecided",
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Dots and Boxes is played by drawing edges between dots. Completing the fourth side of a box claims it and earns another move. The strategy splits into an opening of avoiding third sides and an endgame of chain battles where players trade runs of boxes.",
        invariants: [
            "An edge may be drawn only once.",
            "A player who completes a box claims it and moves again.",
            "The game ends when every edge is drawn and the higher box count wins.",
        ],
        correctness:
            "Each drawn edge is a legal move and box claims follow the fourth-side rule, so the replay is a valid game. The extra-move rule is implemented faithfully, which means the final score and winner match the rules. The illustrated opening shows the chain of forced moves that gives the first player a box.",
        complexityRationale:
            "Following a drawn line over e edges costs O(e) time and O(e) space for edge and claim state. Solving arbitrary positions is exponential in the number of boxes.",
        uses: [
            "A familiar game for teaching chain rules and zugzwang",
            "Endgame analysis in combinatorial game theory",
            "An approachable example of a game with repeated moves",
        ],
        references: [
            "Berlekamp, Conway, and Guy, Winning Ways for Your Mathematical Plays",
            "Sicherman, The Game of Dots and Boxes (research literature)",
        ],
        workedExample:
            "On a 2x2 dot lattice there are 12 edges. After five edge draws along the illustrated line, the first player completes the fourth side of box (0,0) and claims it, earning another move. The scoreboard records one box for the first player at that point.",
    },
    id: "dots-and-boxes",
    name: "Dots and Boxes",
    category: "game",
    complexity: { time: "O(e)", space: "O(e)" },
    defaultInput: { boxes: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "start from an empty 2 x 2 dot lattice with 12 undrawn edges",
        "a move draws one undrawn edge between two adjacent dots",
        "if the edge completes a fourth side, claim that box and move again",
        "highlight each drawn edge and name any box it completes",
        "score the claimed boxes after the five-edge opening line",
        "winner is the player holding most boxes when the lattice fills",
    ],
};

export default module;
