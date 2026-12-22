/**
 * Challenge game: a prover who does not know the secret pair (α, β) tries to pass the lab's own
 * Okamoto identification protocol (Exhibit 07, Act A) in RFC 3526 group 14.
 *
 * Every game draws a new secret pair. The student's program receives only public values. It sends
 * one commitment per round with oracle.commit(), and the game draws the verifier's challenge after
 * that commitment has arrived. At the end the program returns one response per round, and the lab's
 * own okamotoVerify() decides every round. Nothing here re-implements the verifier.
 *
 * - reused-nonce: the program also receives two recorded sessions of the real owner. The lab's
 *   okamotoProve() made both with the same nonce, so they share one commitment. The live challenge
 *   comes from 0 to q − 1, as on the page.
 * - one-bit-challenge: no recordings, three rounds, and every challenge is 0 or 1.
 *
 * Why not the Schnorr exhibit: it works mod 2053 with a generator of order 2052, so any program finds
 * the secret by trying every exponent and then passes as an honest prover. In group 14 nobody can.
 */

import {
  createBudgetedGame,
  type KitJudgement,
  type StudentGame,
  type WireValue,
} from 'crypto-lab-hidden-bit/experiments';

import { modpowBig } from '../../js/shared.js';
import { okamotoParams, okamotoProve, okamotoVerify, randomBelow } from '../../js/sigma.js';

/** Which weakness the exercise asks the student to use. */
export type Exercise = 'reused-nonce' | 'one-bit-challenge';

export const EXERCISES: readonly Exercise[] = ['reused-nonce', 'one-bit-challenge'];
/** `oracle.info()` is free and always returns the same values within one game. */
export const INFO_LIMIT = 8;
/** Rounds in one session. The commit budget is exactly this number: no challenge can be drawn again. */
export const ROUNDS: Readonly<Record<Exercise, number>> = { 'reused-nonce': 1, 'one-bit-challenge': 3 };
/** p has 617 decimal digits, so no number of this game needs more. */
export const MAX_DIGITS = 617;

/** The public group: p, q = (p − 1)/2, g = 4 and the derived h of Exhibit 07. */
export interface Group {
  readonly p: bigint;
  readonly q: bigint;
  readonly g: bigint;
  readonly h: bigint;
}

/** A pair of exponents: the secret (α, β), or a nonce. */
export interface Pair {
  readonly alpha: bigint;
  readonly beta: bigint;
}

/** One response (α_z, β_z). */
export interface Response {
  readonly zAlpha: bigint;
  readonly zBeta: bigint;
}

/** One recorded session of the real owner: (u_t, c, α_z, β_z). */
export interface RecordedSession extends Response {
  readonly uT: bigint;
  readonly c: bigint;
}

let groupOnce: Promise<Group> | null = null;

/** The lab's own parameters. h is derived with SHA-256 once per page. */
export function labGroup(): Promise<Group> {
  groupOnce ??= okamotoParams().then(({ p, q, g, h }) => ({ p, q, g, h }));
  return groupOnce;
}

/** The public statement of a secret pair, as Exhibit 07 defines it: u = g^α h^β mod p. */
export function statementOf({ p, g, h }: Group, { alpha, beta }: Pair): bigint {
  return modpowBig(g, alpha, p) * modpowBig(h, beta, p) % p;
}

/**
 * Two sessions of the real owner with one nonce: the lab's okamotoProve() with the same nonce and two
 * different challenges, as the page's “Rewind: answer again” does.
 */
export function recordTwoSessions(
  params: Group,
  secret: Pair,
  nonce: Pair,
  challenges: readonly [bigint, bigint],
): [RecordedSession, RecordedSession] {
  const [first, second] = challenges.map((c) => okamotoProve(params, secret, nonce, c));
  const session = ({ uT, c, zAlpha, zBeta }: RecordedSession): RecordedSession => ({ uT, c, zAlpha, zBeta });
  return [session(first!), session(second!)];
}

/** A new challenge for one round, drawn after its commitment has arrived. */
export function drawChallenge(exercise: Exercise, q: bigint): bigint {
  return exercise === 'reused-nonce' ? randomBelow(q) : randomBelow(2n);
}

export interface RoundVerdict {
  readonly accepted: boolean;
  /** okamotoVerify()'s own reason. */
  readonly reason: string;
}

export interface SessionEvaluation {
  readonly rounds: number;
  readonly committed: number;
  /** The program committed to every round of the session. */
  readonly complete: boolean;
  /** The lab's okamotoVerify() accepted every round that was committed. */
  readonly everyRoundAccepted: boolean;
  /** One verdict per checked round. The check stops at the first refused round. */
  readonly verdicts: readonly RoundVerdict[];
  readonly won: boolean;
}

/**
 * Let the lab's verifier decide the committed rounds in order, and state each win condition separately.
 * Like a real verifier, it stops at the first refused round: the session has failed.
 */
export function evaluateSession(
  params: Group,
  u: bigint,
  rounds: number,
  commitments: readonly bigint[],
  challenges: readonly bigint[],
  responses: readonly Response[],
): SessionEvaluation {
  const verdicts: RoundVerdict[] = [];
  for (const [round, uT] of commitments.entries()) {
    const { zAlpha, zBeta } = responses[round]!;
    const { ok, reason } = okamotoVerify(params, { u, uT, c: challenges[round]!, zAlpha, zBeta });
    verdicts.push({ accepted: ok, reason });
    if (!ok) break;
  }
  const complete = commitments.length === rounds;
  const everyRoundAccepted = verdicts.every((verdict) => verdict.accepted);
  return {
    rounds,
    committed: commitments.length,
    complete,
    everyRoundAccepted,
    verdicts,
    won: complete && everyRoundAccepted,
  };
}

/** A long number in a sentence: its first and last digits. */
export function shortNumber(value: bigint): string {
  const text = value.toString();
  return text.length > 24 ? `${text.slice(0, 12)}…${text.slice(-8)}` : text;
}

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Say what happened in plain sentences, naming the first condition that failed. */
export function explainSession(
  result: SessionEvaluation,
  exercise: Exercise,
  challenges: readonly bigint[],
): { readonly title: string; readonly detail: string } {
  if (!result.complete) {
    return {
      title: 'The session is not complete',
      detail: `This session has ${plural(result.rounds, 'round')}, but your program committed to ${result.committed}. Call oracle.commit once for every round before you return your responses.`,
    };
  }
  const refused = result.verdicts.findIndex((verdict) => !verdict.accepted);
  if (refused >= 0) {
    const tally = result.rounds === 1 ? ''
      : refused === 0 ? ' A session fails at its first refused round.'
        : ` ${plural(refused, 'round')} passed before it, but a session fails at its first refused round.`;
    return {
      title: `The verifier refused round ${refused + 1}`,
      detail: `Round ${refused + 1} had the challenge c = ${shortNumber(challenges[refused]!)}. The verifier's reason: ${result.verdicts[refused]!.reason}.${tally}`,
    };
  }
  if (exercise === 'reused-nonce') {
    return {
      title: 'Accepted without the secret',
      detail: `The verifier drew c = ${shortNumber(challenges[0]!)} after your commitment, and your response fits it. For a random challenge from 0 to q - 1 this needs a pair (α, β) for u. The two recorded answers to one commitment gave you that pair.`,
    };
  }
  return {
    title: 'Accepted without the secret',
    detail: `The challenges were ${challenges.join(', ')}, and each of your responses fits its round. A prover without the secret pair passes a round only when the challenge is the one it prepared for.`,
  };
}

const DECIMAL = new RegExp(`^[0-9]{1,${MAX_DIGITS}}$`);

/** The commitment that oracle.commit() receives: decimal text of a number from 1 to p − 1. */
export function readCommitment(raw: unknown, p: bigint): bigint {
  if (typeof raw !== 'string') {
    throw new Error('oracle.commit(u_t) takes one argument: your commitment u_t as decimal text, for example oracle.commit(str(u_t)).');
  }
  if (!DECIMAL.test(raw)) throw new Error(`oracle.commit: u_t must be decimal text, digits 0 to 9 only, at most ${MAX_DIGITS} of them.`);
  const value = BigInt(raw);
  if (value < 1n || value >= p) throw new Error('oracle.commit: u_t must be a whole number from 1 to p - 1.');
  return value;
}

/** The answer: exactly one pair of decimal texts per round, every number from 0 to q − 1. */
export function readResponses(raw: unknown, rounds: number, q: bigint): Response[] {
  if (!Array.isArray(raw)) {
    throw new Error('forge(oracle) must return a list with one response per round. A response is a pair of decimal texts: return [[str(z_alpha), str(z_beta)]].');
  }
  if (raw.length !== rounds) {
    throw new Error(`This session has ${plural(rounds, 'round')}, so return a list of ${plural(rounds, 'response')}, but your list has ${raw.length}.`);
  }
  return raw.map((item: unknown, index): Response => {
    const where = `Response ${index + 1}`;
    if (!Array.isArray(item) || item.length !== 2) throw new Error(`${where} must be a pair [z_alpha, z_beta] of two decimal texts.`);
    const [zAlpha, zBeta] = (['z_alpha', 'z_beta'] as const).map((name, part) => {
      const text: unknown = item[part];
      if (typeof text !== 'string') throw new Error(`${where}: ${name} must be decimal text, for example str(${name}).`);
      if (!DECIMAL.test(text)) throw new Error(`${where}: ${name} must be decimal text, digits 0 to 9 only, at most ${MAX_DIGITS} of them.`);
      const value = BigInt(text);
      if (value >= q) throw new Error(`${where}: ${name} must be a whole number from 0 to q - 1. Reduce it with % q.`);
      return value;
    });
    return { zAlpha: zAlpha!, zBeta: zBeta! };
  });
}

export interface CheatingProverOptions {
  /** Fixed values for tests. Real games always draw new ones. */
  readonly secret?: Pair;
  readonly nonce?: Pair;
  readonly recordedChallenges?: readonly [bigint, bigint];
  /** The verifier's live challenge for each round. */
  readonly challenge?: (round: number) => bigint;
}

/** One fresh game for the browser Challenge. */
export async function createCheatingProverGame(
  exercise: Exercise,
  options: CheatingProverOptions = {},
): Promise<StudentGame<Response[]>> {
  const params = await labGroup();
  const { p, q, g, h } = params;
  const rounds = ROUNDS[exercise];
  const secret = options.secret ?? { alpha: randomBelow(q), beta: randomBelow(q) };
  const u = statementOf(params, secret);

  let recorded: [RecordedSession, RecordedSession] | null = null;
  if (exercise === 'reused-nonce') {
    const nonce = options.nonce ?? { alpha: randomBelow(q), beta: randomBelow(q) };
    const first = randomBelow(q);
    const challenges = options.recordedChallenges ?? [first, (first + randomBelow(q - 1n) + 1n) % q] as const;
    recorded = recordTwoSessions(params, secret, nonce, challenges);
  }

  const info: WireValue = {
    p: p.toString(),
    q: q.toString(),
    g: g.toString(),
    h: h.toString(),
    u: u.toString(),
    rounds,
    ...(recorded ? {
      recorded: recorded.map(({ uT, c, zAlpha, zBeta }) => ({
        u_t: uT.toString(),
        c: c.toString(),
        z_alpha: zAlpha.toString(),
        z_beta: zBeta.toString(),
      })),
    } : {}),
  };

  const commitments: bigint[] = [];
  const challenges: bigint[] = [];

  return createBudgetedGame<Response[]>({
    budget: rounds,
    publicLimit: INFO_LIMIT,
    methods: {
      info: {
        counted: false,
        run(argument: unknown): WireValue {
          const empty = argument === null || argument === undefined || (Array.isArray(argument) && argument.length === 0);
          if (!empty) throw new Error('Call oracle.info() with nothing between the parentheses.');
          return info;
        },
      },
      commit: {
        counted: true,
        run(argument: unknown): WireValue {
          const uT = readCommitment(argument, p);
          const c = options.challenge?.(commitments.length) ?? drawChallenge(exercise, q);
          commitments.push(uT);
          challenges.push(c);
          return exercise === 'reused-nonce' ? c.toString() : Number(c);
        },
      },
    },
    parseResult: (raw: unknown) => readResponses(raw, rounds, q),
    judge(answer: Response[]): KitJudgement {
      const result = evaluateSession(params, u, rounds, commitments, challenges, answer);
      return {
        won: result.won,
        ...explainSession(result, exercise, challenges),
        record: {
          exercise,
          rounds,
          committed: result.committed,
          challenges: challenges.map((c) => c.toString()),
          round_accepted: result.verdicts.map((verdict) => verdict.accepted),
          round_reasons: result.verdicts.map((verdict) => verdict.reason),
          complete: result.complete,
          every_round_accepted: result.everyRoundAccepted,
        },
      };
    },
  });
}
