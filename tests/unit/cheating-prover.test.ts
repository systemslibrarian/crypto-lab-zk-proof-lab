import { readFileSync } from 'node:fs';
import type { StudentGame } from 'crypto-lab-hidden-bit/experiments';
import { describe, expect, it } from 'vitest';

import { egcd, modpowBig } from '../../js/shared.js';
import { TOY_OKAMOTO_PARAMS, okamotoExtract, okamotoVerify } from '../../js/sigma.js';
import {
  EXERCISES,
  INFO_LIMIT,
  MAX_DIGITS,
  ROUNDS,
  createCheatingProverGame,
  drawChallenge,
  evaluateSession,
  explainSession,
  labGroup,
  readCommitment,
  readResponses,
  recordTwoSessions,
  shortNumber,
  statementOf,
  type Exercise,
  type Group,
  type Pair,
  type Response,
} from '../../src/challenge/cheating-prover';

/** Values computed outside this repository with Python's pow() and hashlib; p as OpenSSL prints it. */
const fixture = JSON.parse(readFileSync(new URL('../../python/fixtures/cheating-prover.json', import.meta.url), 'utf8')) as {
  p: string; q: string; g: string; h: string; p_hex: string; u: string; not_a_member: string;
  witness: { alpha: string; beta: string };
  nonce: { alpha: string; beta: string };
  recorded: { u_t: string; c: string; z_alpha: string; z_beta: string }[];
  extracted: { alpha: string; beta: string };
  live: { c: string; nonce_alpha: string; nonce_beta: string; u_t: string; z_alpha: string; z_beta: string };
  simulated: { z_alpha: string; z_beta: string; prepared_for: Record<'0' | '1', { u_t: string; accepted_for_c0: boolean; accepted_for_c1: boolean }> };
};

const SLOW = { timeout: 120_000 };
const big = (text: string): bigint => BigInt(text);
const SECRET: Pair = { alpha: big(fixture.witness.alpha), beta: big(fixture.witness.beta) };
const NONCE: Pair = { alpha: big(fixture.nonce.alpha), beta: big(fixture.nonce.beta) };
const RECORDED_CHALLENGES = [big(fixture.recorded[0]!.c), big(fixture.recorded[1]!.c)] as const;

type Info = { p: string; q: string; g: string; h: string; u: string; rounds: number; recorded?: { u_t: string; c: string; z_alpha: string; z_beta: string }[] };
type Game = StudentGame<Response[]>;
const info = async (game: Game): Promise<Info> => await game.oracles.info([]) as unknown as Info;
const commit = async (game: Game, uT: bigint): Promise<bigint> => BigInt(await game.oracles.commit(uT.toString()) as string | number);
const text = (responses: readonly Response[]): string[][] => responses.map(({ zAlpha, zBeta }) => [zAlpha.toString(), zBeta.toString()]);

function inverse(value: bigint, modulus: bigint): bigint {
  const { x } = egcd(((value % modulus) + modulus) % modulus, modulus);
  return ((x % modulus) + modulus) % modulus;
}

function publicGroup(given: Info): Group {
  return { p: big(given.p), q: big(given.q), g: big(given.g), h: big(given.h) };
}

/** The worked solution of the first exercise: two answers for one commitment give the secret. */
async function extractAndAnswer(game: Game, forgetNonce = false): Promise<Response[]> {
  const given = await info(game);
  const { p, q, g, h } = publicGroup(given);
  const [first, second] = given.recorded!.map((session) => ({ c: big(session.c), zAlpha: big(session.z_alpha), zBeta: big(session.z_beta) }));
  // The control forgets the nonce: it reads z = c·secret from the first session alone.
  const dc = forgetNonce ? first!.c : first!.c - second!.c;
  const dAlpha = forgetNonce ? first!.zAlpha : first!.zAlpha - second!.zAlpha;
  const dBeta = forgetNonce ? first!.zBeta : first!.zBeta - second!.zBeta;
  const alpha = (((dAlpha * inverse(dc, q)) % q) + q) % q;
  const beta = (((dBeta * inverse(dc, q)) % q) + q) % q;
  const nonce = { alpha: 123456789n, beta: 987654321n };
  const c = await commit(game, statementOf({ p, q, g, h }, nonce));
  return [{ zAlpha: (nonce.alpha + c * alpha) % q, zBeta: (nonce.beta + c * beta) % q }];
}

/** A commitment prepared for one guessed challenge: u_t = g^α_z h^β_z u^(−guess). */
function prepared(group: Group, u: bigint, guess: bigint, response: Response): bigint {
  const opened = statementOf(group, { alpha: response.zAlpha, beta: response.zBeta });
  return opened * inverse(modpowBig(u, guess, group.p), group.p) % group.p;
}

const PREPARED: Response[] = [
  { zAlpha: big(fixture.simulated.z_alpha), zBeta: big(fixture.simulated.z_beta) },
  { zAlpha: 5n, zBeta: 7n },
  { zAlpha: big(fixture.simulated.z_beta), zBeta: 11n },
];

describe('ZK Proof Lab Challenge: a prover without the secret', () => {
  it('pins the rounds, the free info calls and the values that each exercise discloses', SLOW, async () => {
    expect(EXERCISES).toEqual(['reused-nonce', 'one-bit-challenge']);
    expect(INFO_LIMIT).toBe(8);
    expect(ROUNDS).toEqual({ 'reused-nonce': 1, 'one-bit-challenge': 3 });
    expect(MAX_DIGITS).toBe(fixture.p.length);
    const shared = { p: fixture.p, q: fixture.q, g: fixture.g, h: fixture.h, u: fixture.u };

    const nonce = await info(await createCheatingProverGame('reused-nonce', { secret: SECRET, nonce: NONCE, recordedChallenges: RECORDED_CHALLENGES }));
    expect(nonce).toEqual({ ...shared, rounds: 1, recorded: fixture.recorded });
    const oneBit = await info(await createCheatingProverGame('one-bit-challenge', { secret: SECRET }));
    expect(oneBit).toEqual({ ...shared, rounds: 3 });
    for (const given of [nonce, oneBit]) {
      expect(JSON.stringify(given)).not.toContain(fixture.witness.alpha);
      expect(JSON.stringify(given)).not.toContain(fixture.witness.beta);
      expect(JSON.stringify(given)).not.toContain(fixture.nonce.alpha);
    }
  });

  it('reproduces the group, the statement and the decisions computed outside this repository', SLOW, async () => {
    const group = await labGroup();
    expect(group.p.toString(16)).toBe(fixture.p_hex);
    expect([group.p, group.q, group.g, group.h].map(String)).toEqual([fixture.p, fixture.q, fixture.g, fixture.h]);
    expect(statementOf(group, SECRET).toString()).toBe(fixture.u);

    const recorded = recordTwoSessions(group, SECRET, NONCE, RECORDED_CHALLENGES);
    expect(recorded.map(({ uT, c, zAlpha, zBeta }) => ({ u_t: String(uT), c: String(c), z_alpha: String(zAlpha), z_beta: String(zBeta) })))
      .toEqual(fixture.recorded);
    const u = big(fixture.u);
    const extracted = okamotoExtract(group, { u, ...recorded[0] }, { u, ...recorded[1] });
    expect([extracted.alpha, extracted.beta].map(String)).toEqual([fixture.extracted.alpha, fixture.extracted.beta]);
    expect(fixture.extracted).toEqual(fixture.witness);

    const live = fixture.live;
    expect(okamotoVerify(group, { u, uT: big(live.u_t), c: big(live.c), zAlpha: big(live.z_alpha), zBeta: big(live.z_beta) }).ok).toBe(true);
    for (const guess of ['0', '1'] as const) {
      const uT = big(fixture.simulated.prepared_for[guess].u_t);
      expect(prepared(group, u, BigInt(guess), PREPARED[0]!)).toBe(uT);
      for (const c of [0n, 1n]) {
        const verdict = okamotoVerify(group, { u, uT, c, ...PREPARED[0]! });
        expect(verdict.ok).toBe(fixture.simulated.prepared_for[guess][c === 0n ? 'accepted_for_c0' : 'accepted_for_c1']);
      }
    }
    expect(okamotoVerify(group, { u, uT: big(fixture.not_a_member), c: 0n, zAlpha: 0n, zBeta: 0n }).reason).toBe('u_t is not in the order-q subgroup');
    // The fixed prover uses a fresh nonce: its two sessions have different commitments, and nothing can be extracted.
    const fresh = recordTwoSessions(group, SECRET, { alpha: NONCE.alpha + 1n, beta: NONCE.beta }, [RECORDED_CHALLENGES[1], RECORDED_CHALLENGES[1]]);
    expect(() => okamotoExtract(group, { u, ...recorded[0] }, { u, ...fresh[1] })).toThrow(/same statement and commitment/);
  });

  it('is won by the extraction in fresh games and never by forgetting the nonce', SLOW, async () => {
    for (let trial = 0; trial < 2; trial += 1) {
      const game = await createCheatingProverGame('reused-nonce');
      const outcome = await game.finish(game.parseResult(text(await extractAndAnswer(game))));
      expect(outcome).toMatchObject({ won: true, title: 'Accepted without the secret' });

      const control = await createCheatingProverGame('reused-nonce');
      const lost = await control.finish(control.parseResult(text(await extractAndAnswer(control, true))));
      expect(lost).toMatchObject({ won: false, title: 'The verifier refused round 1' });
    }
  });

  it('accepts a prover without the secret exactly when every challenge is the one it prepared for', SLOW, async () => {
    const group = await labGroup();
    const u = big(fixture.u);
    const guesses = [1n, 0n, 1n];
    const commitments = guesses.map((guess, round) => prepared(group, u, guess, PREPARED[round]!));
    let wins = 0;
    for (let sequence = 0; sequence < 8; sequence += 1) {
      const challenges = [0, 1, 2].map((round) => BigInt((sequence >> round) & 1));
      const game = await createCheatingProverGame('one-bit-challenge', { secret: SECRET, challenge: (round) => challenges[round]! });
      for (const uT of commitments) await commit(game, uT);
      const outcome = await game.finish(game.parseResult(text(PREPARED)));
      expect(outcome.won).toBe(challenges.every((c, round) => c === guesses[round]));
      wins += Number(outcome.won);
    }
    // One of the 8 equally likely challenge sequences: the predicted rate (1/2)^3 = 12.5%.
    expect(wins).toBe(1);

    // An answer that was not prepared before the challenge never fits.
    const unprepared = await createCheatingProverGame('one-bit-challenge', { secret: SECRET, challenge: () => 0n });
    for (const uT of commitments) await commit(unprepared, uT);
    const lost = await unprepared.finish(unprepared.parseResult([['1', '2'], ['3', '4'], ['5', '6']]));
    expect(lost).toMatchObject({ won: false, title: 'The verifier refused round 1' });
  });

  it('still has passing responses after a wrong guess, but two answers to one commitment give the pair', SLOW, async () => {
    const group = await labGroup();
    const u = big(fixture.u);
    // Prepared for c = 0, but the verifier draws c = 1: the prepared response fails, and the owner's shift of it passes.
    const answer = PREPARED[0]!;
    const uT = prepared(group, u, 0n, answer);
    const other = { zAlpha: (answer.zAlpha + SECRET.alpha) % group.q, zBeta: (answer.zBeta + SECRET.beta) % group.q };
    expect(okamotoVerify(group, { u, uT, c: 1n, ...answer }).ok).toBe(false);
    expect(okamotoVerify(group, { u, uT, c: 1n, ...other }).ok).toBe(true);
    // Whoever has both responses can calculate the pair, so a prover without it cannot find the second one.
    expect(okamotoExtract(group, { u, uT, c: 1n, ...other }, { u, uT, c: 0n, ...answer })).toMatchObject({ ...SECRET, ok: true });

    // In the lab's toy group, all responses can be tried: q of the q² pass, for every commitment and both challenges.
    const toy = TOY_OKAMOTO_PARAMS;
    const all = Array.from({ length: Number(toy.q) }, (_, value) => BigInt(value));
    const toyU = statementOf(toy, { alpha: 5n, beta: 7n });
    const passing = all.flatMap((r) => [0n, 1n].map((c) => all.flatMap((zAlpha) => all.filter((zBeta) =>
      okamotoVerify(toy, { u: toyU, uT: modpowBig(toy.g, r, toy.p), c, zAlpha, zBeta }).ok)).length));
    expect(passing).toEqual(Array(2 * all.length).fill(all.length));

    // So the worked program may say that you cannot find such a response, and not that there is none.
    const worked = readFileSync(new URL('../../python/solutions/one_bit_challenge.py', import.meta.url), 'utf8');
    expect(worked).toContain('# If c == guess, this response passes. If not, you cannot find a response that passes.');
    expect(worked).not.toMatch(/no response/i);
  });

  it('draws a new secret, a new nonce and every challenge after its commitment', SLOW, async () => {
    const [first, second] = [await createCheatingProverGame('reused-nonce'), await createCheatingProverGame('reused-nonce')];
    const [a, b] = [await info(first), await info(second)];
    expect(a.u).not.toBe(b.u);
    expect(a.recorded![0]!.u_t).toBe(a.recorded![1]!.u_t);
    expect(a.recorded![0]!.u_t).not.toBe(b.recorded![0]!.u_t);
    expect(a.recorded![0]!.c).not.toBe(a.recorded![1]!.c);
    expect(a.recorded![0]!.c).not.toBe(b.recorded![0]!.c);
    const live = [await commit(first, 4n), await commit(second, 4n)];
    expect(live[0]).not.toBe(live[1]);
    expect(live[0]! < big(a.q)).toBe(true);

    const oneBit = [await createCheatingProverGame('one-bit-challenge'), await createCheatingProverGame('one-bit-challenge')];
    expect((await info(oneBit[0]!)).u).not.toBe((await info(oneBit[1]!)).u);

    // The challenge function runs inside commit(), after the commitment arrived.
    const seen: number[] = [];
    const ordered = await createCheatingProverGame('one-bit-challenge', { secret: SECRET, challenge: (round) => { seen.push(round); return 1n; } });
    expect(seen).toEqual([]);
    await commit(ordered, 4n);
    expect(seen).toEqual([0]);

    const q = big(fixture.q);
    const bits = Array.from({ length: 64 }, () => drawChallenge('one-bit-challenge', q));
    expect(new Set(bits)).toEqual(new Set([0n, 1n]));
    const wide = Array.from({ length: 4 }, () => drawChallenge('reused-nonce', q));
    expect(new Set(wide).size).toBe(4);
    expect(wide.every((c) => c >= 0n && c < q && c > 2n ** 1000n)).toBe(true);
  });

  it('needs a complete session and every round accepted, each on its own', SLOW, async () => {
    const group = await labGroup();
    const u = big(fixture.u);
    const fits = prepared(group, u, 1n, PREPARED[0]!);
    const conditions = (commitments: bigint[], challenges: bigint[], rounds = 3): unknown => {
      const { complete, everyRoundAccepted, won } = evaluateSession(group, u, rounds, commitments, challenges, [PREPARED[0]!, PREPARED[0]!, PREPARED[0]!]);
      return { complete, everyRoundAccepted, won };
    };
    expect(conditions([fits, fits, fits], [1n, 1n, 1n])).toEqual({ complete: true, everyRoundAccepted: true, won: true });
    expect(conditions([fits, fits], [1n, 1n])).toEqual({ complete: false, everyRoundAccepted: true, won: false });
    expect(conditions([fits, fits, fits], [1n, 1n, 0n])).toEqual({ complete: true, everyRoundAccepted: false, won: false });
    expect(conditions([fits, fits, fits], [0n, 1n, 1n])).toEqual({ complete: true, everyRoundAccepted: false, won: false });
    expect(conditions([fits], [1n], 1)).toEqual({ complete: true, everyRoundAccepted: true, won: true });
    expect(conditions([], [], 1)).toEqual({ complete: false, everyRoundAccepted: true, won: false });
  });

  it('names the first thing that went wrong in plain words', SLOW, async () => {
    const group = await labGroup();
    const u = big(fixture.u);
    const fits = prepared(group, u, 1n, PREPARED[0]!);
    const explain = (exercise: Exercise, commitments: bigint[], challenges: bigint[]): string => {
      const rounds = ROUNDS[exercise];
      const result = evaluateSession(group, u, rounds, commitments, challenges, Array(rounds).fill(PREPARED[0]!));
      const { title, detail } = explainSession(result, exercise, challenges);
      return `${title}: ${detail}`;
    };
    expect(explain('one-bit-challenge', [fits], [1n])).toBe('The session is not complete: This session has 3 rounds, but your program committed to 1. Call oracle.commit once for every round before you return your responses.');
    expect(explain('reused-nonce', [], [])).toContain('This session has 1 round, but your program committed to 0.');
    expect(explain('one-bit-challenge', [fits, fits, fits], [1n, 0n, 1n])).toBe(
      "The verifier refused round 2: Round 2 had the challenge c = 0. The verifier's reason: verifier equation does not hold. 1 round passed before it, but a session fails at its first refused round.",
    );
    expect(explain('one-bit-challenge', [big(fixture.not_a_member), fits, fits], [1n, 1n, 1n])).toBe(
      "The verifier refused round 1: Round 1 had the challenge c = 1. The verifier's reason: u_t is not in the order-q subgroup. A session fails at its first refused round.",
    );
    expect(explain('one-bit-challenge', [fits, fits, fits], [1n, 1n, 0n])).toContain('2 rounds passed before it, but a session fails');
    expect(explain('one-bit-challenge', [fits, fits, fits], [1n, 1n, 1n])).toBe(
      'Accepted without the secret: The challenges were 1, 1, 1, and each of your responses fits its round. A prover without the secret pair passes a round only when the challenge is the one it prepared for.',
    );
    const c = big(fixture.live.c);
    expect(explain('reused-nonce', [fits], [c])).toBe(`The verifier refused round 1: Round 1 had the challenge c = ${shortNumber(c)}. The verifier's reason: verifier equation does not hold.`);
    const live = big(fixture.live.u_t);
    const result = evaluateSession(group, u, 1, [live], [c], [{ zAlpha: big(fixture.live.z_alpha), zBeta: big(fixture.live.z_beta) }]);
    expect(Object.values(explainSession(result, 'reused-nonce', [c])).join(': ')).toBe(
      `Accepted without the secret: The verifier drew c = ${shortNumber(c)} after your commitment, and your response fits it. For a random challenge from 0 to q - 1 this needs a pair (α, β) for u. The two recorded answers to one commitment gave you that pair.`,
    );
    expect(shortNumber(c)).toBe(`${fixture.live.c.slice(0, 12)}…${fixture.live.c.slice(-8)}`);
    expect(shortNumber(123456789012345678901234n)).toBe('123456789012345678901234');
  });

  it('refuses every answer of the wrong shape or with a wrong number', () => {
    const p = big(fixture.p);
    const q = big(fixture.q);
    expect(readCommitment('1', p)).toBe(1n);
    expect(readCommitment(fixture.u, p)).toBe(big(fixture.u));
    expect(readCommitment('0004', p)).toBe(4n);
    for (const wrong of [4, null, [], ['4'], new Uint8Array([4]), { u_t: '4' }]) {
      expect(() => readCommitment(wrong, p)).toThrow('oracle.commit(u_t) takes one argument: your commitment u_t as decimal text, for example oracle.commit(str(u_t)).');
    }
    for (const wrong of ['', '-4', '+4', ' 4', '4 ', '0x4', '4.0', '1e3', '٤', '9'.repeat(MAX_DIGITS + 1)]) {
      expect(() => readCommitment(wrong, p)).toThrow(`oracle.commit: u_t must be decimal text, digits 0 to 9 only, at most ${MAX_DIGITS} of them.`);
    }
    for (const wrong of ['0', fixture.p, (p + 1n).toString(), '9'.repeat(MAX_DIGITS)]) {
      expect(() => readCommitment(wrong, p)).toThrow('oracle.commit: u_t must be a whole number from 1 to p - 1.');
    }

    expect(readResponses([['0', (q - 1n).toString()]], 1, q)).toEqual([{ zAlpha: 0n, zBeta: q - 1n }]);
    expect(readResponses([['1', '2'], ['3', '4'], ['5', '6']], 3, q)).toHaveLength(3);
    for (const wrong of ['1', 7, null, { responses: [] }, new Uint8Array(2)]) {
      expect(() => readResponses(wrong, 1, q)).toThrow('forge(oracle) must return a list with one response per round.');
    }
    expect(() => readResponses([], 1, q)).toThrow('This session has 1 round, so return a list of 1 response, but your list has 0.');
    expect(() => readResponses(['1', '2'], 1, q)).toThrow('This session has 1 round, so return a list of 1 response, but your list has 2.');
    expect(() => readResponses([['1', '2']], 3, q)).toThrow('This session has 3 rounds, so return a list of 3 responses, but your list has 1.');
    for (const wrong of ['1', ['1'], ['1', '2', '3'], { z_alpha: '1', z_beta: '2' }]) {
      expect(() => readResponses([wrong], 1, q)).toThrow('Response 1 must be a pair [z_alpha, z_beta] of two decimal texts.');
    }
    expect(() => readResponses([['1', '2'], ['3']], 2, q)).toThrow('Response 2 must be a pair');
    expect(() => readResponses([[1, '2']], 1, q)).toThrow('Response 1: z_alpha must be decimal text, for example str(z_alpha).');
    expect(() => readResponses([['1', null]], 1, q)).toThrow('Response 1: z_beta must be decimal text, for example str(z_beta).');
    expect(() => readResponses([['-1', '2']], 1, q)).toThrow(`Response 1: z_alpha must be decimal text, digits 0 to 9 only, at most ${MAX_DIGITS} of them.`);
    expect(() => readResponses([['1', '']], 1, q)).toThrow('Response 1: z_beta must be decimal text, digits 0 to 9 only');
    expect(() => readResponses([[q.toString(), '2']], 1, q)).toThrow('Response 1: z_alpha must be a whole number from 0 to q - 1. Reduce it with % q.');
    expect(() => readResponses([['2', (q + 5n).toString()]], 1, q)).toThrow('Response 1: z_beta must be a whole number from 0 to q - 1.');
  });

  it('stops the game on an argument to info(), too many calls or a bad commitment', SLOW, async () => {
    const argument = await createCheatingProverGame('one-bit-challenge', { secret: SECRET });
    await expect(argument.oracles.info('u')).rejects.toThrow('Call oracle.info() with nothing between the parentheses.');
    await expect(argument.oracles.info([])).rejects.toThrow(/ended/);
    const none = await createCheatingProverGame('one-bit-challenge', { secret: SECRET });
    await none.oracles.info(null);
    await none.oracles.info(undefined);

    const busy = await createCheatingProverGame('one-bit-challenge', { secret: SECRET });
    for (let call = 0; call < INFO_LIMIT; call += 1) await busy.oracles.info([]);
    await expect(busy.oracles.info([])).rejects.toThrow('This game allows at most 8 calls to its public helper oracles.');

    for (const exercise of EXERCISES) {
      const game = await createCheatingProverGame(exercise, { secret: SECRET, nonce: NONCE, recordedChallenges: RECORDED_CHALLENGES });
      for (let round = 0; round < ROUNDS[exercise]; round += 1) await commit(game, 4n);
      await expect(game.oracles.commit('4')).rejects.toThrow(`Over budget: this game allows ${ROUNDS[exercise]} oracle call`);
    }
    const bad = await createCheatingProverGame('one-bit-challenge', { secret: SECRET });
    await expect(bad.oracles.commit(4)).rejects.toThrow('as decimal text');
    await expect(bad.oracles.commit('4')).rejects.toThrow(/ended/);
    const zero = await createCheatingProverGame('reused-nonce', { secret: SECRET, nonce: NONCE, recordedChallenges: RECORDED_CHALLENGES });
    await expect(zero.oracles.commit('0')).rejects.toThrow('from 1 to p - 1');

    // The challenge of the first exercise is decimal text, the one of the second a number.
    const wide = await createCheatingProverGame('reused-nonce', { secret: SECRET, nonce: NONCE, recordedChallenges: RECORDED_CHALLENGES, challenge: () => 5n });
    expect(await wide.oracles.commit('4')).toBe('5');
    const narrow = await createCheatingProverGame('one-bit-challenge', { secret: SECRET, challenge: () => 1n });
    expect(await narrow.oracles.commit('4')).toBe(1);
  });

  it('records the challenges and the decision of every round', SLOW, async () => {
    const group = await labGroup();
    const u = big(fixture.u);
    const challenges = [1n, 0n, 1n];
    const game = await createCheatingProverGame('one-bit-challenge', { secret: SECRET, challenge: (round) => challenges[round]! });
    for (const response of PREPARED) await commit(game, prepared(group, u, 1n, response));
    const outcome = await game.finish(game.parseResult(text(PREPARED)));
    expect(outcome.won).toBe(false);
    expect(outcome.record).toEqual({
      exercise: 'one-bit-challenge',
      rounds: 3,
      committed: 3,
      challenges: ['1', '0', '1'],
      round_accepted: [true, false],
      round_reasons: ['equation holds', 'verifier equation does not hold'],
      complete: true,
      every_round_accepted: false,
    });
    expect(outcome.queries.map((query) => query.method)).toEqual(['commit', 'commit', 'commit']);
  });
});
