/**
 * One deliberate mistake per entry, in the code that decides who wins the Challenge.
 * check-challenge-mutations.mjs applies them one at a time and requires the named test to fail.
 */
export const sourceFile = 'src/challenge/cheating-prover.ts';
export const testFile = 'tests/unit/cheating-prover.test.ts';

const contract = 'pins the rounds, the free info calls and the values that each exercise discloses';
const published = 'reproduces the group, the statement and the decisions computed outside this repository';
const rate = 'accepts a prover without the secret exactly when every challenge is the one it prepared for';
const fresh = 'draws a new secret, a new nonce and every challenge after its commitment';
const conditions = 'needs a complete session and every round accepted, each on its own';
const words = 'names the first thing that went wrong in plain words';
const shape = 'refuses every answer of the wrong shape or with a wrong number';
const misuse = 'stops the game on an argument to info(), too many calls or a bad commitment';
const record = 'records the challenges and the decision of every round';

export const mutations = [
  // The two win conditions, each removed or loosened on its own.
  { name: 'a complete session is dropped from the win', owner: conditions,
    before: 'won: complete && everyRoundAccepted,', after: 'won: everyRoundAccepted,' },
  { name: 'the accepted rounds are dropped from the win', owner: conditions,
    before: 'won: complete && everyRoundAccepted,', after: 'won: complete,' },
  { name: 'one commitment counts as a complete session', owner: conditions,
    before: 'const complete = commitments.length === rounds;', after: 'const complete = commitments.length > 0;' },
  { name: 'one accepted round is enough', owner: conditions,
    before: 'const everyRoundAccepted = verdicts.every((verdict) => verdict.accepted);',
    after: 'const everyRoundAccepted = verdicts.some((verdict) => verdict.accepted);' },
  { name: 'the decision of okamotoVerify() is ignored', owner: conditions,
    before: 'verdicts.push({ accepted: ok, reason });', after: 'verdicts.push({ accepted: ok || reason !== "", reason });' },
  { name: 'the check goes on after a refused round', owner: record,
    before: '    if (!ok) break;\n', after: '' },

  // Each round is judged with its own challenge and its own response.
  { name: 'every round is checked against the first challenge', owner: rate,
    before: 'c: challenges[round]!, zAlpha, zBeta });', after: 'c: challenges[0]!, zAlpha, zBeta });' },
  { name: 'every round is checked with the first response', owner: rate,
    before: 'const { zAlpha, zBeta } = responses[round]!;', after: 'const { zAlpha, zBeta } = responses[0]!;' },
  { name: 'the verifier checks the first commitment in every round', owner: rate,
    before: 'okamotoVerify(params, { u, uT, c:', after: 'okamotoVerify(params, { u, uT: commitments[0]!, c:' },
  { name: 'the two numbers of a response are swapped', owner: shape,
    before: 'return { zAlpha: zAlpha!, zBeta: zBeta! };', after: 'return { zAlpha: zBeta!, zBeta: zAlpha! };' },

  // The group and the owner's sessions.
  { name: 'h is replaced by g', owner: published,
    before: 'okamotoParams().then(({ p, q, g, h }) => ({ p, q, g, h }));', after: 'okamotoParams().then(({ p, q, g, h }) => ({ p, q, g, h: g }));' },
  { name: 'the statement uses α twice', owner: published,
    before: 'return modpowBig(g, alpha, p) * modpowBig(h, beta, p) % p;', after: 'return modpowBig(g, alpha, p) * modpowBig(h, alpha, p) % p;' },
  { name: 'the owner uses a new nonce for its second session', owner: published,
    before: 'challenges.map((c) => okamotoProve(params, secret, nonce, c));',
    after: 'challenges.map((c) => okamotoProve(params, secret, { alpha: nonce.alpha + c, beta: nonce.beta }, c));' },

  // What info() discloses, and its limits.
  { name: 'info() gives q in place of p', owner: contract,
    before: '    p: p.toString(),\n', after: '    p: q.toString(),\n' },
  { name: 'info() gives a wrong u', owner: contract,
    before: '    u: u.toString(),\n', after: '    u: (u + 1n).toString(),\n' },
  { name: 'info() also gives the secret α', owner: contract,
    before: '    u: u.toString(),\n', after: '    u: u.toString(),\n    alpha: secret.alpha.toString(),\n' },
  { name: 'info() gives a wrong number of rounds', owner: contract,
    before: '    u: u.toString(),\n    rounds,\n', after: '    u: u.toString(),\n    rounds: rounds + 1,\n' },
  { name: 'info() gives β_z in place of α_z', owner: contract,
    before: 'z_alpha: zAlpha.toString(),', after: 'z_alpha: zBeta.toString(),' },
  { name: 'the second exercise has 2 rounds', owner: contract,
    before: "'one-bit-challenge': 3 };", after: "'one-bit-challenge': 2 };" },
  { name: 'nine free info calls', owner: contract,
    before: 'export const INFO_LIMIT = 8;', after: 'export const INFO_LIMIT = 9;' },
  { name: 'the game allows one info call too many', owner: misuse,
    before: 'publicLimit: INFO_LIMIT,', after: 'publicLimit: INFO_LIMIT + 1,' },
  { name: 'an argument to info() is accepted', owner: misuse,
    before: "if (!empty) throw new Error('Call oracle.info()", after: "if (empty === null) throw new Error('Call oracle.info()" },
  { name: 'one commitment too many is allowed', owner: misuse,
    before: 'budget: rounds,', after: 'budget: rounds + 1,' },
  { name: 'the one-bit challenge travels as text', owner: misuse,
    before: "return exercise === 'reused-nonce' ? c.toString() : Number(c);", after: 'return c.toString();' },

  // Fresh randomness in every game.
  { name: 'every game has the same secret', owner: fresh,
    before: 'const secret = options.secret ?? { alpha: randomBelow(q), beta: randomBelow(q) };',
    after: 'const secret = options.secret ?? { alpha: 5n, beta: 7n };' },
  { name: 'every game has the same nonce', owner: fresh,
    before: 'const nonce = options.nonce ?? { alpha: randomBelow(q), beta: randomBelow(q) };',
    after: 'const nonce = options.nonce ?? { alpha: 3n, beta: 8n };' },
  { name: 'every game records the same first challenge', owner: fresh,
    before: 'const first = randomBelow(q);', after: 'const first = 12345n;' },
  { name: 'both recorded sessions have the same challenge', owner: fresh,
    before: '[first, (first + randomBelow(q - 1n) + 1n) % q]', after: '[first, first]' },
  { name: 'the live challenge of the first exercise is one bit', owner: fresh,
    before: "exercise === 'reused-nonce' ? randomBelow(q) : randomBelow(2n);", after: "exercise === 'reused-nonce' ? randomBelow(2n) : randomBelow(2n);" },
  { name: 'the one-bit challenge is always 0', owner: fresh,
    before: "exercise === 'reused-nonce' ? randomBelow(q) : randomBelow(2n);", after: "exercise === 'reused-nonce' ? randomBelow(q) : 0n;" },
  { name: 'the first challenge is drawn when the game starts', owner: fresh,
    before: '  const challenges: bigint[] = [];\n', after: '  const challenges: bigint[] = [];\n  options.challenge?.(0);\n' },

  // Reading the commitment and the answer.
  { name: 'a commitment that is not text is read anyway', owner: shape,
    before: "if (typeof raw !== 'string') {\n    throw new Error('oracle.commit(u_t)", after: "if (typeof raw === 'number') {\n    throw new Error('oracle.commit(u_t)" },
  { name: 'decimal text may carry a sign or spaces', owner: shape,
    before: 'const DECIMAL = new RegExp(`^[0-9]{1,${MAX_DIGITS}}$`);', after: 'const DECIMAL = new RegExp(`[0-9]{1,${MAX_DIGITS}}`);' },
  { name: 'decimal text may have 700 digits', owner: contract,
    before: 'export const MAX_DIGITS = 617;', after: 'export const MAX_DIGITS = 700;' },
  { name: 'the commitment 0 is accepted', owner: shape,
    before: 'if (value < 1n || value >= p)', after: 'if (value < 0n || value >= p)' },
  { name: 'the commitment p is accepted', owner: shape,
    before: 'if (value < 1n || value >= p)', after: 'if (value < 1n || value > p)' },
  { name: 'an answer that is not a list is read anyway', owner: shape,
    before: 'if (!Array.isArray(raw)) {', after: "if (typeof raw === 'string') {" },
  { name: 'extra responses are accepted', owner: shape,
    before: 'if (raw.length !== rounds) {', after: 'if (raw.length < rounds) {' },
  { name: 'a response with three numbers is accepted', owner: shape,
    before: 'if (!Array.isArray(item) || item.length !== 2)', after: 'if (!Array.isArray(item) || item.length < 2)' },
  { name: 'a response number that is not text is read anyway', owner: shape,
    before: "if (typeof text !== 'string') throw", after: "if (typeof text === 'number') throw" },
  { name: 'the response q is accepted', owner: shape,
    before: 'if (value >= q) throw', after: 'if (value > q) throw' },

  // The words the student reads, and the record.
  { name: 'the refused round is counted from 0', owner: words,
    before: 'title: `The verifier refused round ${refused + 1}`,', after: 'title: `The verifier refused round ${refused}`,' },
  { name: 'the session is called complete when it is not', owner: words,
    before: '  if (!result.complete) {\n    return {', after: '  if (!result.complete && result.committed === 0) {\n    return {' },
  { name: 'the rounds before the refused one are not counted', owner: words,
    before: ': ` ${plural(refused, \'round\')} passed before it, but', after: ': ` ${plural(refused + 1, \'round\')} passed before it, but' },
  { name: 'long challenges are not shortened', owner: words,
    before: 'text.length > 24 ?', after: 'text.length > 2400 ?' },
  { name: 'the record shows the wrong challenges', owner: record,
    before: 'challenges: challenges.map((c) => c.toString()),', after: 'challenges: challenges.map((c) => (c + 1n).toString()),' },
  { name: 'the record repeats the complete session as the accepted rounds', owner: record,
    before: 'every_round_accepted: result.everyRoundAccepted,', after: 'every_round_accepted: result.complete,' },
];
