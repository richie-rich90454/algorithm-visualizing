/**
 * mental-poker.ts - Mental Poker with Commuting Encryption (SRA)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two players want to shuffle and deal cards over a network without a trusted
 * dealer. Each player owns an RSA-style encryption exponent and the matching
 * decryption exponent under one shared modulus. A card is encrypted by every
 * player in turn, so it carries one lock per player, and the deck is shuffled
 * between layers. Because modular exponentiation commutes, the locks can be
 * removed in any order. To deal, the players peel the chosen card, and only
 * that card becomes visible while the rest of the deck stays locked.
 *
 * ---------------------------------------------------------------------------
 * Scope of the model
 * ---------------------------------------------------------------------------
 * This is a small exact teaching model with toy primes and a known totient.
 * The arithmetic is exact for the chosen modulus. It does not model the joint
 * key generation, the zero-knowledge proofs that a real protocol needs to
 * prevent cheating, or any cryptographic security at these sizes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(players * deck * log exponent) modular multiplications
 *   Space: O(deck) for the card values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The first row is the deck as it moves through encryption rounds.
 *   - The table cell shows a card only after every lock is removed.
 *   - Locked cards are shown in the visited color, the dealt card in green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface PlayerKey {
    e: number;
    d?: number;
}

interface MentalPokerInput {
    modulus?: number;
    phi?: number;
    players?: PlayerKey[];
    deck?: number[];
    shuffles?: number[][];
    deal?: number;
}

/** Extended Euclid returning the inverse of a modulo m, or -1. */
function modInverse(a: number, m: number): number {
    let oldR = a;
    let r = m;
    let oldS = 1;
    let s = 0;
    while (r !== 0) {
        const quotient = Math.floor(oldR / r);
        const nextR = oldR - quotient * r;
        oldR = r;
        r = nextR;
        const nextS = oldS - quotient * s;
        oldS = s;
        s = nextS;
    }
    if (oldR !== 1) return -1;
    return ((oldS % m) + m) % m;
}

/** Square-and-multiply modular exponentiation. */
function modPow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let factor = ((base % modulus) + modulus) % modulus;
    let power = exponent;
    while (power > 0) {
        if (power % 2 === 1) {
            result = (result * factor) % modulus;
        }
        factor = (factor * factor) % modulus;
        power = Math.floor(power / 2);
    }
    return result;
}

/** Apply a permutation: result[i] = values[permutation[i]]. */
function applyPermutation(values: number[], permutation: number[]): number[] {
    return values.map((_value, index) => values[permutation[index] ?? index] ?? 0);
}

function cell(index: number, label: string, value: number, state: EntityState): VisualEntity {
    return {
        id: `card-${index}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    };
}

/** Encrypt, shuffle, and deal one card. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MentalPokerInput | null) ?? {};
    const modulus = typeof task.modulus === "number" && task.modulus > 10 ? Math.trunc(task.modulus) : 3233;
    const phi = typeof task.phi === "number" && task.phi > 1 ? Math.trunc(task.phi) : 3120;
    const rawPlayers = Array.isArray(task.players) && task.players.length > 0 ? task.players : [{ e: 17 }, { e: 7 }];
    const players = rawPlayers.slice(0, 4).map((player) => {
        const e = Math.trunc(player?.e ?? 3);
        const d = typeof player?.d === "number" ? Math.trunc(player.d) : modInverse(e, phi);
        return { e, d };
    });
    const deck = (Array.isArray(task.deck) && task.deck.length > 0 ? task.deck : [2, 3, 4, 5, 6, 7, 8, 9])
        .slice(0, 10)
        .map((value) => Math.trunc(value));
    const shuffles = Array.isArray(task.shuffles) ? task.shuffles : [[3, 0, 5, 1, 7, 2, 6, 4], [2, 5, 0, 6, 1, 7, 3, 4]];
    const dealCount = Math.max(1, Math.min(typeof task.deal === "number" ? task.deal : 1, deck.length));

    const rounds: number[][] = [[...deck]];
    let current = [...deck];
    for (let p = 0; p < players.length; p += 1) {
        current = current.map((value) => modPow(value, players[p]?.e ?? 1, modulus));
        rounds.push([...current]);
        const permutation = shuffles[p] ?? deck.map((_v, index) => index);
        current = applyPermutation(current, permutation);
        rounds.push([...current]);
    }

    const peeled: number[] = [];
    let dealt = current[0] ?? 0;
    for (let p = players.length - 1; p >= 0; p -= 1) {
        dealt = modPow(dealt, players[p]?.d ?? 1, modulus);
        peeled.push(dealt);
    }
    const table = peeled[peeled.length - 1] ?? dealt;
    const valid = deck.includes(table);

    function deckCells(stage: number, highlight: number): VisualEntity[] {
        const values = rounds[Math.min(stage, rounds.length - 1)] ?? deck;
        return values.map((value, index) => {
            const state: EntityState =
                index === highlight ? "active" : stage === 0 ? "idle" : stage === rounds.length - 1 ? "visited" : "comparing";
            return cell(index, `${value}`, value, state);
        });
    }

    const meta = (extra: Record<string, number | string | boolean | number[]>): Record<string, number | string | boolean | number[]> => ({
        modulus,
        phi,
        deck,
        encrypted: current,
        table: valid ? table : -1,
        valid,
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: deckCells(0, -1),
        edges: [],
        description: `Shared modulus ${modulus} with totient ${phi}; ${players.length} players hold exponents ${players.map((p) => p.e).join(", ")}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta({ stage: 0, table: -1 }),
    };
    step += 1;

    for (let p = 0; p < players.length; p += 1) {
        yield {
            stepNumber: step,
            entities: deckCells(2 * p + 1, -1),
            edges: [],
            description: `Player ${p + 1} raises every card to the public exponent ${players[p]?.e} modulo ${modulus}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta({ stage: 2 * p + 1, player: p + 1, table: -1 }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: deckCells(2 * p + 2, -1),
            edges: [],
            description: `Player ${p + 1} shuffles the locked deck, hiding which card is which.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta({ stage: 2 * p + 2, player: p + 1, table: -1 }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: deckCells(rounds.length - 1, 0),
        edges: [],
        description: `Dealing the top card ${current[0]}, which carries ${players.length} locks.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: meta({ stage: rounds.length - 1, card: current[0], table: -1 }),
    };
    step += 1;

    for (let p = players.length - 1; p >= 0; p -= 1) {
        const index = players.length - 1 - p;
        yield {
            stepNumber: step,
            entities: deckCells(rounds.length - 1, 0),
            edges: [],
            description: `Player ${p + 1} removes its lock with the private exponent, leaving ${peeled[index]}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta({ stage: rounds.length - 1, card: peeled[index] ?? 0, peel: index + 1, table: -1 }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: deckCells(rounds.length - 1, 0),
        edges: [],
        description: `Exponentiation commutes, so the locks came off in reverse order and the card reads ${table}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: meta({ stage: rounds.length - 1, table: valid ? table : -1 }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: deckCells(rounds.length - 1, 0),
        edges: [],
        description: valid ? `The revealed card ${table} is a member of the original deck.` : `The revealed card ${table} is not a member of the deck.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta({ stage: rounds.length - 1, table: valid ? table : -1 }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: deckCells(rounds.length - 1, 0),
        edges: [],
        description: `Done: ${dealCount === 1 ? "one card was" : "cards were"} revealed while ${deck.length - 1} cards stayed locked.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: meta({ stage: rounds.length - 1, dealt: dealCount, table: valid ? table : -1 }),
    };
}

/** The mental poker module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A physical deck hides cards because you cannot see through the backs. On a network there are no backs, so each player locks every card with a secret exponent instead. Locks made by different players commute, which means the deck can be shuffled while locked and any single card can be unlocked by removing one layer at a time. The other cards keep their layers and stay hidden.",
        invariants: [
            "A card with k locks is the original value raised to the product of the k encryption exponents.",
            "Removing the locks in any order returns the same plaintext because exponentiation commutes.",
            "After a shuffle the multiset of locked cards is unchanged.",
        ],
        correctness:
            "For a modulus n and exponents where e_i d_i is one modulo the totient, raising m to e_i and then to d_i returns m by Euler's theorem when m is coprime to n. Since (m^e1)^e2 equals (m^e2)^e1, all players can layer and peel independently. A shuffle only permutes the deck, so the dealt card is always one of the original cards, which the final membership check confirms.",
        complexityRationale:
            "Each of the p players exponentiates all c cards, and exponentiation costs O(log e) multiplications, giving O(p c log e) work. The deck of c values dominates the space.",
        uses: [
            "Card games without a trusted server",
            "Commutative encryption demonstrations",
            "Teaching the role of zero-knowledge proofs in fair exchange",
        ],
        references: [
            "Shamir, Rivest, and Adleman, Mental Poker, MIT Technical Report, 1979",
            "Goldwasser and Micali, Probabilistic Encryption, 1984",
        ],
        workedExample:
            "With modulus 3233 and totient 3120, take exponents 17 and 7. A card 5 becomes 5^17, then that value is raised to 7. Peeling with the matching private exponents in the other order returns 5, because the two products of exponents are congruent modulo the totient.",
    },
    id: "mental-poker",
    name: "Mental Poker (SRA)",
    category: "cryptography-security",
    complexity: { time: "O(players * deck * log e)", space: "O(deck)" },
    defaultInput: {
        modulus: 3233,
        phi: 3120,
        players: [{ e: 17 }, { e: 7 }],
        deck: [2, 3, 4, 5, 6, 7, 8, 9],
        shuffles: [
            [3, 0, 5, 1, 7, 2, 6, 4],
            [2, 5, 0, 6, 1, 7, 3, 4],
        ],
        deal: 1,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "agree on a shared modulus and give each player an encryption and decryption exponent",
        "every player encrypts each card with their public exponent",
        "shuffle the encrypted deck after each encryption",
        "to deal, select one encrypted card from the deck",
        "each player removes their layer by raising it to their private exponent",
        "since exponentiation commutes, the layers come off in any order",
        "publish the fully decrypted card and check it is a valid deck value",
        "done: one card is revealed while the rest of the deck stays hidden",
    ],
};

export default module;
