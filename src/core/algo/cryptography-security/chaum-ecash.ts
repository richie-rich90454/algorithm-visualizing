/**
 * chaum-ecash.ts - Chaum's Blind-Signature Electronic Cash
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Electronic cash lets a payer withdraw a coin from a bank, spend it at a
 * merchant, and have the merchant deposit it, without the bank learning which
 * coin went where. The payer picks a serial number s, blinds it as
 * m = s * r^e mod n, and the bank signs the blinded value with its private
 * exponent d. Dividing out the blinding factor r leaves s^d, a valid bank
 * signature on the coin. The merchant checks that the signature verifies
 * against s, and the bank records s when the coin is deposited. Presenting the
 * same coin twice is therefore detected as a double spend.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log d) modular multiplications per exponentiation
 *   Space: O(1) for the coin, blinding factor, and signature
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The first row holds the coin's serial, blinded value, bank signature,
 *     and unblinded coin.
 *   - The second row is the bank's ledger of deposited serial numbers.
 *   - A rejected deposit turns red and reports the double spend.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface EcashInput {
    serial?: number;
    blinding?: number;
}

const P = 61;
const Q = 53;
const N = P * Q;
const PHI = (P - 1) * (Q - 1);
const E = 17;
const D = 2753;

/** Fast modular exponentiation for small non-negative exponents. */
export function modPow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let b = ((base % modulus) + modulus) % modulus;
    let e = exponent;
    while (e > 0) {
        if (e & 1) result = (result * b) % modulus;
        b = (b * b) % modulus;
        e >>= 1;
    }
    return result;
}

/** Modular inverse via the extended Euclidean algorithm, or -1 if absent. */
export function modInverse(value: number, modulus: number): number {
    let a = ((value % modulus) + modulus) % modulus;
    let b = modulus;
    let x = 1;
    let y = 0;
    while (b > 0) {
        const quotient = Math.floor(a / b);
        const nextA = a - quotient * b;
        a = b;
        b = nextA;
        const nextX = x - quotient * y;
        x = y;
        y = nextX;
    }
    return a === 1 ? ((x % modulus) + modulus) % modulus : -1;
}

interface CoinState {
    serial: number;
    blinded: number;
    bankSignature: number;
    coin: number;
}

interface Display {
    coin: Partial<CoinState>;
    ledger: number[];
    verified: boolean;
    doubleSpend: boolean;
}

/** Build the two-row cell grid for one frame. */
function makeCells(display: Display, active: string): VisualEntity[] {
    const headers = ["serial s", "blinded m", "bank sig b", "coin c"];
    const values = [
        display.coin.serial,
        display.coin.blinded,
        display.coin.bankSignature,
        display.coin.coin,
    ];
    const entities: VisualEntity[] = headers.map((header, index) => {
        const value = values[index];
        let state: EntityState = value === undefined ? "idle" : "visited";
        if (active === `coin-${index}`) state = "active";
        if (index === 3 && display.doubleSpend) state = "error";
        if (index === 3 && display.verified) state = "sorted";
        return {
            id: `coin-${index}`,
            type: "cell",
            label: `${header}: ${value === undefined ? "-" : value}`,
            value: value ?? -1,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, field: header },
        };
    });
    const capacity = Math.max(4, display.ledger.length);
    for (let slot = 0; slot < capacity; slot += 1) {
        const serial = display.ledger[slot];
        let state: EntityState = serial === undefined ? "idle" : "sorted";
        if (active === `ledger-${slot}`) state = display.doubleSpend ? "error" : "active";
        entities.push({
            id: `ledger-${slot}`,
            type: "cell",
            label: serial === undefined ? "ledger: -" : `ledger: ${serial}`,
            value: serial ?? -1,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: slot, serial: serial ?? -1 },
        });
    }
    return entities;
}

/** The electronic cash generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EcashInput | null) ?? {};
    const serial =
        typeof task.serial === "number" && task.serial > 0 && task.serial < N ? Math.floor(task.serial) : 7;
    const blinding =
        typeof task.blinding === "number" && modInverse(Math.floor(task.blinding), N) > 0
            ? Math.floor(task.blinding)
            : 11;

    const inverse = modInverse(blinding, N);
    const blinded = (serial * modPow(blinding, E, N)) % N;
    const bankSignature = modPow(blinded, D, N);
    const coin = (bankSignature * inverse) % N;
    const ledger: number[] = [];
    const display: Display = { coin: {}, ledger, verified: false, doubleSpend: false };
    const cols = 4;
    const meta = (extra: Record<string, number | string | boolean | number[]> = {}) => ({
        modulus: N,
        publicExponent: E,
        rows: 2,
        cols,
        serial,
        blinded,
        bankSignature,
        coin,
        verified: display.verified,
        doubleSpend: display.doubleSpend,
        ledger: [...ledger],
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeCells(display, ""),
        edges: [],
        description: `Bank publishes modulus n = ${N} and exponent e = ${E}; it keeps the private exponent d = ${D}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta({ phase: "setup" }),
    };

    display.coin.serial = serial;
    yield {
        stepNumber: step++,
        entities: makeCells(display, "coin-0"),
        edges: [],
        description: `Payer picks serial ${serial} for the coin; the serial is what the bank will later use to spot reuse.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta({ phase: "serial" }),
    };

    display.coin.blinded = blinded;
    yield {
        stepNumber: step++,
        entities: makeCells(display, "coin-1"),
        edges: [],
        description: `Payer blinds the coin: ${serial} * ${blinding}^${E} mod ${N} = ${blinded}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: meta({ phase: "blind", blinding }),
    };

    display.coin.bankSignature = bankSignature;
    yield {
        stepNumber: step++,
        entities: makeCells(display, "coin-2"),
        edges: [],
        description: `Bank signs the blinded value: ${blinded}^${D} mod ${N} = ${bankSignature}; it cannot see the serial.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: meta({ phase: "sign" }),
    };

    display.coin.coin = coin;
    yield {
        stepNumber: step++,
        entities: makeCells(display, "coin-3"),
        edges: [],
        description: `Payer unblinds with ${inverse}: ${bankSignature} * ${inverse} mod ${N} = ${coin}, which is ${serial}^${D} mod ${N}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: meta({ phase: "unblind", inverse }),
    };

    display.verified = modPow(coin, E, N) === serial;
    yield {
        stepNumber: step++,
        entities: makeCells(display, "coin-3"),
        edges: [],
        description: `Merchant verifies ${coin}^${E} mod ${N} = ${modPow(coin, E, N)}, which matches the serial ${serial}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: meta({ phase: "verify" }),
    };

    const firstDeposit = !ledger.includes(serial);
    if (firstDeposit) ledger.push(serial);
    yield {
        stepNumber: step++,
        entities: makeCells(display, "ledger-0"),
        edges: [],
        description: `Merchant deposits the coin; the bank ${firstDeposit ? "records" : "already has"} serial ${serial} in its ledger.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta({ phase: "deposit", firstDeposit }),
    };

    const alreadySpent = ledger.includes(serial);
    display.doubleSpend = alreadySpent;
    display.verified = false;
    yield {
        stepNumber: step++,
        entities: makeCells(display, "ledger-0"),
        edges: [],
        description: alreadySpent
            ? `Second deposit of serial ${serial} rejected: the bank already has it, so this is a double spend.`
            : `First deposit of serial ${serial} accepted.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: meta({ phase: "double-spend", alreadySpent }),
    };

    yield {
        stepNumber: step,
        entities: makeCells(display, ""),
        edges: [],
        description: `Done: the coin verifies as ${serial}^${D} mod ${N}, was spent once, and reuse is detected by its serial.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: meta({ phase: "done", acceptedDeposits: 1, rejectedDeposits: 1 }),
    };
}

/** The electronic cash module. */
const module: AlgorithmModule = {
    id: "chaum-ecash",
    name: "Chaum's Electronic Cash",
    category: "cryptography-security",
    complexity: { time: "O(log d)", space: "O(1)" },
    defaultInput: { serial: 7, blinding: 11 },
    visualType: "grid",
    run,
    pseudocode: [
        "bank publishes RSA modulus n and exponent e, keeps d",
        "payer chooses a unique serial number s for the coin",
        "payer blinds it as m = s * r^e mod n with a random r",
        "bank signs the blinded value, b = m^d mod n",
        "payer unblinds: c = b * r^-1 mod n = s^d",
        "merchant checks c^e mod n equals s before accepting",
        "merchant deposits c and the bank records the serial s",
        "if s was already recorded the bank flags a double spend",
        "done: each coin is spendable once and the serial identifies it",
    ],
    education: {
        intuition:
            "A normal signature would reveal which coin the bank signed. Blinding hides it: multiply the serial by a secret random factor raised to the public exponent, get that disguised value signed, then divide the factor out. The bank's signature survives the division because RSA is multiplicatively homomorphic, so the payer ends up with a valid signature on the plain serial that the bank never saw. The merchant checks the signature, and the bank only learns the serial at deposit time, which is enough to catch reuse.",
        invariants: [
            "The blinding factor r is invertible modulo n, so the unblinding step is well defined.",
            "After unblinding, c^e mod n equals the serial s.",
            "The bank's ledger contains each deposited serial at most once.",
        ],
        correctness:
            "RSA gives (s * r^e)^d = s^d * r^(e d) = s^d * r (mod n) because e d is congruent to one modulo phi(n) for r coprime to n. Multiplying by r inverse yields s^d, so the merchant's check (s^d)^e = s passes. The signature is independent of r, so the bank cannot link the withdrawal to the deposit, while the unique serial lets it detect a second deposit of the same coin.",
        complexityRationale:
            "Each exponentiation uses O(log exponent) modular multiplications by square and multiply, and all values are bounded by n, so the work and storage are constant with respect to the coin size.",
        uses: [
            "Privacy-preserving digital payments and token systems",
            "Teaching blind signatures and unlinkability",
            "Foundations of anonymous credentials",
        ],
        references: [
            "Chaum, Blind Signatures for Untraceable Payments, CRYPTO 1982",
            "Chaum, Fiat, and Naor, Untraceable Electronic Cash, CRYPTO 1988",
            "Rivest, Shamir, and Adleman, A Method for Obtaining Digital Signatures, 1978",
        ],
        workedExample:
            "With n = 3233, e = 17, d = 2753, serial 7, and blinding 11: the blinded value is 7 * 11^17 mod 3233 = 2029. The bank signs it to 240, and unblinding with 11^-1 = 294 gives 2667. Checking 2667^17 mod 3233 returns 7, so the merchant accepts, and a second deposit of serial 7 is flagged.",
    },
};

export default module;
