/**
 * solitaire-cipher.ts - Solitaire (Pontifex) Card Cipher
 *
 * Solitaire turns a shuffled deck of 54 cards into a keystream. Each card is
 * dealt: joker A moves down one, joker B moves down two, the deck is cut around
 * the jokers, and a count cut moves cards based on the bottom card. The card at
 * the position named by the top card is the next keystream value, reduced
 * modulo 26. Letters are added to that value for encryption and subtracted for
 * decryption. This is a teaching model of the hand cipher, not a modern
 * cryptographic recommendation.
 *
 * Time:  O(m * d) for m keystream cards over a deck of d cards
 * Space: O(d) deck plus O(m) keystream
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DECK_SIZE = 54;
const JOKER_A = 53;
const JOKER_B = 54;

export interface SolitaireTrace {
    /** Deck after each of the four operations, in order. */
    stages: number[][];
    /** The keystream card, or null when a joker forced another shuffle. */
    card: number | null;
}

export interface SolitaireStreamResult {
    stream: number[];
    deck: number[];
    traces: SolitaireTrace[];
}

function normalizeDeck(cards: number[]): number[] {
    const seen = new Set<number>();
    const deck: number[] = [];
    for (const card of cards) {
        const value = Math.trunc(card);
        if (value >= 1 && value <= DECK_SIZE && !seen.has(value)) {
            seen.add(value);
            deck.push(value);
        }
    }
    for (let value = 1; value <= DECK_SIZE; value += 1) {
        if (!seen.has(value)) deck.push(value);
    }
    return deck.slice(0, DECK_SIZE);
}

function moveJoker(deck: number[], joker: number, steps: number): void {
    for (let step = 0; step < steps; step += 1) {
        const index = deck.indexOf(joker);
        if (index < 0) return;
        deck.splice(index, 1);
        let target = index + 1;
        if (target > DECK_SIZE - 1) target = 1;
        deck.splice(target, 0, joker);
    }
}

function tripleCut(deck: number[]): number[] {
    const first = deck.indexOf(JOKER_A);
    const second = deck.indexOf(JOKER_B);
    const low = Math.min(first, second);
    const high = Math.max(first, second);
    return [...deck.slice(high + 1), ...deck.slice(low, high + 1), ...deck.slice(0, low)];
}

function countCut(deck: number[]): number[] {
    const bottom = deck[deck.length - 1] ?? JOKER_B;
    const count = bottom === JOKER_A || bottom === JOKER_B ? JOKER_A : bottom;
    return [...deck.slice(count, deck.length - 1), ...deck.slice(0, count), bottom];
}

/** Produce a keystream plus the deck snapshots that led to it. */
export function solitaireStream(deckInput: number[], length: number): SolitaireStreamResult {
    let deck = normalizeDeck(deckInput);
    const stream: number[] = [];
    const traces: SolitaireTrace[] = [];
    let guard = 0;
    while (stream.length < Math.max(0, Math.trunc(length)) && guard < 20000) {
        guard += 1;
        moveJoker(deck, JOKER_A, 1);
        const afterA = [...deck];
        moveJoker(deck, JOKER_B, 2);
        const afterB = [...deck];
        deck = tripleCut(deck);
        const afterTriple = [...deck];
        deck = countCut(deck);
        const afterCount = [...deck];
        const top = deck[0] ?? 1;
        const position = top === JOKER_A || top === JOKER_B ? JOKER_A : top;
        const card = deck[Math.max(0, Math.min(DECK_SIZE - 1, position - 1))] ?? 0;
        if (card === JOKER_A || card === JOKER_B) {
            traces.push({ stages: [afterA, afterB, afterTriple, afterCount], card: null });
            continue;
        }
        stream.push(((card - 1) % 26) + 1);
        traces.push({ stages: [afterA, afterB, afterTriple, afterCount], card });
    }
    return { stream, deck, traces };
}

function letters(text: string): number[] {
    return [...text.toUpperCase()]
        .filter((ch) => ch >= "A" && ch <= "Z")
        .map((ch) => ch.charCodeAt(0) - 64);
}

function toLetter(value: number): string {
    return String.fromCharCode(65 + ((((value - 1) % 26) + 26) % 26));
}

export function solitaireEncrypt(
    message: string,
    deck: number[],
): { ciphertext: string; stream: number[] } {
    const values = letters(message);
    const { stream } = solitaireStream(deck, values.length);
    const ciphertext = values.map((value, i) => toLetter(value + (stream[i] ?? 0))).join("");
    return { ciphertext, stream };
}

export function solitaireDecrypt(ciphertext: string, deck: number[]): string {
    const values = letters(ciphertext);
    const { stream } = solitaireStream(deck, values.length);
    return values.map((value, i) => toLetter(value - (stream[i] ?? 0))).join("");
}

function deckBars(deck: number[], highlighted: number[], state: EntityState): VisualEntity[] {
    return deck.map((card, index) => {
        const isJoker = card === JOKER_A || card === JOKER_B;
        const selected = highlighted.includes(card);
        return {
            id: `card-${index}`,
            type: "bar" as const,
            label: isJoker ? (card === JOKER_A ? "JA" : "JB") : String(card),
            value: card,
            state: selected ? "active" : isJoker ? "pivot" : index === 0 ? "comparing" : state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, card, joker: isJoker },
        };
    });
}

interface SolitaireInput {
    message?: string;
    deck?: number[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SolitaireInput | null) ?? {};
    const message =
        typeof task.message === "string" && letters(task.message).length > 0
            ? task.message
            : "ATTACKATDAWN";
    const deckInput =
        Array.isArray(task.deck) && task.deck.length > 0
            ? task.deck
            : [...Array.from({ length: 52 }, (_, i) => i + 1), JOKER_A, JOKER_B];
    const values = letters(message);
    const { stream, traces } = solitaireStream(deckInput, values.length);
    const cipherValues = values.map((value, i) => value + (stream[i] ?? 0));
    const ciphertext = cipherValues.map(toLetter).join("");
    const decrypted = solitaireDecrypt(ciphertext, deckInput);

    let step = 0;
    let workingDeck = normalizeDeck(deckInput);
    const push = (
        codeLineNumber: number,
        description: string,
        deck: number[],
        highlighted: number[],
        state: EntityState,
        meta: Record<string, number | string | boolean | number[] | number[][]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: deckBars(deck, highlighted, state),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta,
        };
        step += 1;
        return frame;
    };

    yield push(
        0,
        `Stripped the message to ${values.length} letter(s) and built a ${DECK_SIZE}-card deck with two jokers.`,
        workingDeck,
        [],
        "idle",
        {
            phase: "init",
            deck: workingDeck,
            stream: [],
            message: values,
        },
    );

    for (let i = 0; i < traces.length; i += 1) {
        const trace = traces[i];
        if (!trace) continue;
        const stageNames = [
            "Joker A moved down one card.",
            "Joker B moved down two cards.",
            "Triple cut around the jokers.",
            "Count cut using the bottom card.",
        ];
        const stageLines = [1, 1, 2, 3];
        for (let stage = 0; stage < trace.stages.length; stage += 1) {
            const snapshot = trace.stages[stage] ?? [];
            workingDeck = snapshot;
            yield push(
                stageLines[stage] ?? 1,
                `Step ${i + 1}.${stage + 1}: ${stageNames[stage]}`,
                snapshot,
                [JOKER_A, JOKER_B],
                "idle",
                {
                    phase: "shuffle",
                    stage: stage + 1,
                    deck: snapshot,
                    stream: stream.slice(0, i),
                    message: values,
                },
            );
        }
        if (trace.card === null) {
            yield push(
                4,
                `The output position held a joker, so the shuffle repeats before a value is emitted.`,
                workingDeck,
                [JOKER_A, JOKER_B],
                "comparing",
                {
                    phase: "retry",
                    deck: workingDeck,
                    stream: stream.slice(0, i),
                    message: values,
                },
            );
        } else {
            yield push(
                4,
                `Top card ${workingDeck[0]} selects position; output card ${trace.card} becomes keystream value ${stream[i]}.`,
                workingDeck,
                [trace.card],
                "visited",
                {
                    phase: "output",
                    deck: workingDeck,
                    card: trace.card,
                    value: stream[i] ?? 0,
                    stream: stream.slice(0, i + 1),
                    message: values,
                },
            );
        }
    }

    for (let i = 0; i < values.length; i += 1) {
        yield push(
            5,
            `Letter ${toLetter(values[i] ?? 1)} plus keystream ${stream[i]} gives ${toLetter(cipherValues[i] ?? 1)}.`,
            workingDeck,
            [],
            "sorted",
            {
                phase: "encrypt",
                deck: workingDeck,
                index: i,
                stream,
                ciphertext: ciphertext.slice(0, i + 1),
                message: values,
            },
        );
    }

    yield push(
        6,
        `Ciphertext ${ciphertext}; decrypting with the same deck returns ${decrypted} (${decrypted === values.map(toLetter).join("")}).`,
        workingDeck,
        [],
        "sorted",
        {
            phase: "done",
            deck: workingDeck,
            stream,
            ciphertext,
            decrypted,
            roundTrip: decrypted === values.map(toLetter).join(""),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Solitaire uses a deck of cards as a portable random generator. Shuffling operations driven only by the joker positions produce a new arrangement each time, and one card is read out as a number. Adding that number to a letter encrypts it, and subtracting it decrypts. Because the deck evolves identically on both sides, sender and receiver stay in sync.",
        invariants: [
            "The deck always contains exactly the 54 distinct cards.",
            "Joker moves, triple cut, and count cut are permutations of the deck.",
            "The keystream value is derived from the deck state after all four operations.",
            "Encryption adds the keystream modulo 26; decryption subtracts it.",
        ],
        correctness:
            "Every deck operation rearranges cards without adding or removing any, so the deck stays a permutation. Given the same starting deck the operations are deterministic, so sender and receiver generate the same keystream. For a letter with value p and keystream k, the ciphertext is p plus k modulo 26, and subtracting k recovers p because addition and subtraction are inverses modulo 26. Retries on joker outputs are part of the same deterministic sequence on both sides.",
        complexityRationale:
            "Each keystream card costs a constant number of passes over the 54-card deck, so m output cards cost O(m * 54) time. The deck is constant size and the keystream grows linearly with the message.",
        uses: [
            "Teaching how a physical process can act as a deterministic keystream",
            "Demonstrating modulo-26 encryption on letters",
            "Exploring why generator state must stay synchronized",
        ],
        references: [
            "Schneier, The Solitaire Encryption Algorithm, Counterpane Systems, 1999",
            "Schneier, Applied Cryptography, chapter on stream ciphers",
        ],
        workedExample:
            "Start from an ordered deck with the two jokers on the bottom. Joker A moves down one, joker B moves down two, the deck is cut around them, and the count cut moves cards named by the bottom card. The card at the position named by the new top card, reduced modulo 26, is added to A to begin the ciphertext.",
    },
    id: "solitaire-cipher",
    name: "Solitaire Card Cipher",
    category: "cryptography-security",
    complexity: { time: "O(m * d)", space: "O(d)" },
    defaultInput: {
        message: "ATTACKATDAWN",
        deck: [...Array.from({ length: 52 }, (_, i) => i + 1), JOKER_A, JOKER_B],
    },
    visualType: "array",
    run,
    pseudocode: [
        "strip the message to letters and build a 54-card deck with two jokers",
        "move joker A down one card, then joker B down two, wrapping below the top",
        "triple cut: swap the blocks above and below the jokers",
        "count cut: move the bottom-card count from the top to just above the bottom",
        "read the top card and take the card at that position, reshuffling on a joker",
        "add the card value modulo 26 to the message letter",
        "report the ciphertext and decrypt it with the same keystream",
    ],
};

export default module;
