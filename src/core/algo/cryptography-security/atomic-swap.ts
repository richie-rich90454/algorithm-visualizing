/**
 * atomic-swap.ts - Hash Time-Locked Atomic Swap
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two parties want to trade coins on different ledgers without trusting each
 * other. Alice picks a secret, publishes only its hash, and locks her coin
 * behind that hash with a long timeout. Bob locks his coin behind the same
 * hash with a shorter timeout. When Alice claims Bob's coin she must reveal
 * the secret, and the revealed secret lets Bob claim Alice's coin. If nobody
 * reveals the secret, both coins refund after their timeouts. The swap is
 * atomic: the secret unlocks both legs or neither.
 *
 * This is a deterministic protocol simulation with abstract legs, not a model
 * of a real blockchain. It ignores fees, mempool delays, and the possibility
 * that a party goes offline exactly between the two claims.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) for k protocol events
 *   Space: O(1) for the two legs and the secret
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row zero is Alice's leg and row one is Bob's leg.
 *   - Columns show the amount, hash, timeout, claimed flag, and refunded flag.
 *   - Row two shows the secret and whether it has been revealed.
 *   - The leg touched by the current event is yellow; settled legs are green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SwapInput {
    secret?: number;
    timeoutA?: number;
    timeoutB?: number;
    schedule?: string[];
}

interface Leg {
    locked: boolean;
    claimed: boolean;
    refunded: boolean;
    timeout: number;
}

const EVENTS = ["lock-a", "lock-b", "claim-b", "claim-a", "refund-a", "refund-b", "claim-b-wrong"];

/** Deterministic toy hash of the secret. */
function hashSecret(secret: number): number {
    let hash = 2166136261;
    hash ^= secret & 0xff;
    hash = Math.imul(hash, 16777619) >>> 0;
    hash ^= (secret >> 8) & 0xff;
    hash = Math.imul(hash, 16777619) >>> 0;
    return hash >>> 0;
}

function makeCells(
    legA: Leg,
    legB: Leg,
    hash: number,
    secret: number,
    revealed: boolean,
    focus: string,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const legs = [
        { name: "A", leg: legA },
        { name: "B", leg: legB },
    ];
    legs.forEach(({ name, leg }, row) => {
        const values = [
            `amt:${name === "A" ? 10 : 10}`,
            `h:${(hash % 97).toString().padStart(2, "0")}`,
            `T:${leg.timeout}`,
            `cl:${leg.claimed ? 1 : 0}`,
            `rf:${leg.refunded ? 1 : 0}`,
        ];
        for (let col = 0; col < values.length; col += 1) {
            let state: EntityState = "idle";
            if (focus === `leg-${name}`) {
                state = "comparing";
            } else if (leg.claimed || leg.refunded) {
                state = leg.claimed ? "sorted" : "visited";
            } else if (leg.locked) {
                state = "active";
            }
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: values[col] ?? "",
                value: col,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, leg: name },
            });
        }
    });
    const secretValues = [`s:${secret}`, `rev:${revealed ? 1 : 0}`];
    secretValues.forEach((label, col) => {
        entities.push({
            id: `cell-2-${col}`,
            type: "cell",
            label,
            value: col,
            state: revealed ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 2, col, leg: "secret" },
        });
    });
    return entities;
}

/** The atomic swap generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SwapInput | null) ?? {};
    const secret = Math.max(0, Math.floor(Number(task.secret ?? 42)) || 0);
    const timeoutA = Math.max(2, Math.floor(Number(task.timeoutA ?? 20)) || 20);
    const timeoutB = Math.max(1, Math.floor(Number(task.timeoutB ?? 10)) || 10);
    const schedule = Array.isArray(task.schedule) && task.schedule.length > 0
        ? task.schedule.slice(0, 12).filter((event): event is string => typeof event === "string" && EVENTS.includes(event))
        : ["lock-a", "lock-b", "claim-b", "claim-a"];
    const hash = hashSecret(secret);
    const legA: Leg = { locked: false, claimed: false, refunded: false, timeout: timeoutA };
    const legB: Leg = { locked: false, claimed: false, refunded: false, timeout: timeoutB };
    let revealed = false;
    let step = 0;

    const emit = (
        description: string,
        codeLine: number,
        focus: string,
        time: number,
    ) => ({
        stepNumber: step++,
        entities: makeCells(legA, legB, hash, secret, revealed, focus),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid" as const,
        meta: {
            rows: 3,
            cols: 5,
            hash,
            secret,
            revealed: revealed ? 1 : 0,
            time,
            timeoutA,
            timeoutB,
            aLocked: legA.locked ? 1 : 0,
            aClaimed: legA.claimed ? 1 : 0,
            aRefunded: legA.refunded ? 1 : 0,
            bLocked: legB.locked ? 1 : 0,
            bClaimed: legB.claimed ? 1 : 0,
            bRefunded: legB.refunded ? 1 : 0,
            claimed: (legA.claimed ? 1 : 0) + (legB.claimed ? 1 : 0),
            refunded: (legA.refunded ? 1 : 0) + (legB.refunded ? 1 : 0),
        },
    });

    yield emit(
        `Alice picks secret ${secret} and publishes only the hash ${hash}.`,
        0,
        "secret",
        0,
    );

    for (let i = 0; i < schedule.length; i += 1) {
        const event = schedule[i]!;
        const time = i + 1;
        let focus = "";
        let description = "";
        let codeLine = 0;

        if (event === "lock-a") {
            focus = "leg-A";
            codeLine = 1;
            if (!legA.locked) {
                legA.locked = true;
                description = `Alice locks her coin behind the hash with timeout ${timeoutA} at t=${time}.`;
            } else {
                description = `Alice's leg is already locked, so the lock at t=${time} is ignored.`;
            }
        } else if (event === "lock-b") {
            focus = "leg-B";
            codeLine = 2;
            if (!legB.locked) {
                legB.locked = true;
                description = `Bob locks his coin behind the same hash with the shorter timeout ${timeoutB} at t=${time}.`;
            } else {
                description = `Bob's leg is already locked, so the lock at t=${time} is ignored.`;
            }
        } else if (event === "claim-b" || event === "claim-b-wrong") {
            focus = "leg-B";
            codeLine = 3;
            const supplied = event === "claim-b" ? secret : secret ^ 0xff;
            if (!legB.locked || legB.claimed || legB.refunded) {
                description = `The claim at t=${time} fails: Bob's leg is not locked and unspent.`;
            } else if (time >= timeoutB) {
                description = `The claim at t=${time} fails: Bob's timeout ${timeoutB} has passed.`;
            } else if (hashSecret(supplied) !== hash) {
                description = `The claim at t=${time} fails: the supplied secret does not match the hash.`;
            } else {
                legB.claimed = true;
                revealed = true;
                description = `Alice claims Bob's leg at t=${time} and reveals the secret ${secret}.`;
            }
        } else if (event === "claim-a") {
            focus = "leg-A";
            codeLine = 4;
            if (!legA.locked || legA.claimed || legA.refunded) {
                description = `The claim at t=${time} fails: Alice's leg is not locked and unspent.`;
            } else if (time >= timeoutA) {
                description = `The claim at t=${time} fails: Alice's timeout ${timeoutA} has passed.`;
            } else if (!revealed) {
                description = `The claim at t=${time} fails: the secret has not been revealed yet.`;
            } else {
                legA.claimed = true;
                description = `Bob claims Alice's leg at t=${time} using the revealed secret.`;
            }
        } else if (event === "refund-a" || event === "refund-b") {
            const isA = event === "refund-a";
            const leg = isA ? legA : legB;
            focus = isA ? "leg-A" : "leg-B";
            codeLine = 5;
            if (!leg.locked || leg.claimed || leg.refunded) {
                description = `The refund at t=${time} fails: the ${isA ? "Alice" : "Bob"} leg is not locked and unspent.`;
            } else if (time < leg.timeout) {
                description = `The refund at t=${time} fails: the timeout ${leg.timeout} has not passed.`;
            } else {
                leg.refunded = true;
                description = `The ${isA ? "Alice" : "Bob"} leg refunds at t=${time} after its timeout.`;
            }
        }

        yield emit(description, codeLine, focus, time);
    }

    const finalTime = Math.max(timeoutA, timeoutB) + 1;
    const refundable = (!legA.claimed && !legA.refunded ? 1 : 0) + (!legB.claimed && !legB.refunded ? 1 : 0);
    yield emit(
        refundable === 0
            ? `At t=${finalTime} both legs are settled, so the refund path is not needed.`
            : `At t=${finalTime} ${refundable} unsettled leg(s) could still refund after their timeouts.`,
        5,
        "",
        finalTime,
    );
    const claimed = (legA.claimed ? 1 : 0) + (legB.claimed ? 1 : 0);
    const refunded = (legA.refunded ? 1 : 0) + (legB.refunded ? 1 : 0);
    yield emit(
        `Outcome: ${claimed} claimed and ${refunded} refunded leg(s); the swap ${claimed === 2 ? "completed" : claimed === 0 ? "refunded" : "left one leg pending"}.`,
        6,
        "",
        finalTime,
    );
}

/** The atomic swap module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A hash works like a locked box with a transparent lid: everyone can see the lock but only the holder of the secret can open it. Alice locks her coin with that hash, and Bob does the same. Whoever claims one leg must open the box, which publishes the secret and lets the other party open the second leg. Timeouts make sure coins are not stuck forever if nobody claims.",
        invariants: [
            "Both legs are locked with the hash of the same secret.",
            "Claiming a leg requires the matching secret and a time before that leg's timeout.",
            "Once the secret is revealed it cannot be hidden again, so the other leg stays claimable until its timeout.",
            "A leg is never both claimed and refunded.",
        ],
        correctness:
            "A claim succeeds only when the supplied secret hashes to the stored value, so a successful claim proves knowledge of the secret. The first successful claim publishes that secret, and since both legs use the same hash the second leg accepts it as well. A refund requires the timeout to have passed and the leg to be unspent; because Bob's timeout is shorter than Alice's, Alice cannot refund before Bob and then keep Bob's coin. Thus along any execution each leg ends in exactly one of locked, claimed, or refunded, and if either leg is claimed both can be, so the swap is all-or-nothing under the stated timing assumptions.",
        complexityRationale:
            "Each protocol event reads and updates a constant number of fields on two legs and one secret, and the toy hash is constant time, so k events cost O(k). The state is a fixed number of scalars, hence O(1) space.",
        uses: [
            "Cross-chain cryptocurrency exchanges",
            "Payment channels and the Lightning Network",
            "Teaching hash locks, time locks, and atomicity assumptions",
        ],
        references: [
            "Nolan, Atomic Swaps: HTLCs, 2013 blog series",
            "Poon and Dryja, The Bitcoin Lightning Network, 2016",
            "Herlihy, Atomic cross-chain swaps, 2018",
        ],
        workedExample:
            "Alice picks secret 42, publishes its hash, and locks ten coins with timeout 20. Bob locks ten coins with timeout 10. At t=3 Alice claims Bob's leg by revealing 42. At t=4 Bob uses 42 to claim Alice's leg. Both legs are claimed. If Alice never revealed the secret, both timeouts would pass and both legs would refund instead.",
    },
    id: "atomic-swap",
    name: "Atomic Swap",
    category: "cryptography-security",
    complexity: { time: "O(k)", space: "O(1)" },
    defaultInput: { secret: 42, timeoutA: 20, timeoutB: 10, schedule: ["lock-a", "lock-b", "claim-b", "claim-a"] },
    visualType: "grid",
    run,
    pseudocode: [
        "Alice picks a secret and publishes only its hash",
        "Alice locks her coin with the hash and a long timeout",
        "Bob locks his coin with the same hash and a shorter timeout",
        "the secret holder claims Bob's coin by revealing the secret",
        "anyone can now claim Alice's coin with the revealed secret",
        "if the secret is never revealed, each coin refunds after its timeout",
        "done: either both legs transfer or both refund",
    ],
};

export default module;
