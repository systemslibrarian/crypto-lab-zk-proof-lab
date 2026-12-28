import 'crypto-lab-hidden-bit/experiments/style.css';
import {
  mountStudentWorkspace,
  type StudentExercise,
  type StudentWorkspace,
} from 'crypto-lab-hidden-bit/experiments';

import oneBitSolution from '../python/solutions/one_bit_challenge.py?raw';
import reusedNonceSolution from '../python/solutions/reused_nonce.py?raw';
import oneBitStarter from '../python/starters/one_bit_challenge.py?raw';
import reusedNonceStarter from '../python/starters/reused_nonce.py?raw';
import { INFO_LIMIT, ROUNDS, createCheatingProverGame, type Response } from './challenge/cheating-prover';

/** The shared panel can also run JavaScript. This lab offers Python only, so this is never shown. */
const UNUSED_JAVASCRIPT = 'async function attack() { return []; }';

const RFC_8235 = 'https://doi.org/10.17487/RFC8235';

/** A Python int this big cannot travel to the page, and the shared runner then prints only digits. */
const SEND_TEXT =
  'Send every big number as decimal text with str(). If you send a Python int, the run stops with “The number … is too large to send”, followed by many digits.';
const OKAMOTO = {
  href: 'https://doi.org/10.1007/3-540-48071-4_3',
  label: 'Okamoto (CRYPTO ’92): the identification scheme of Exhibit 07',
};

const ONE = ROUNDS['reused-nonce'];
const THREE = ROUNDS['one-bit-challenge'];

const REUSED_API =
  `def forge(oracle) -> list. oracle.info() returns a dictionary: "p", "q", "g", "h" and "u" as decimal text, "rounds" (${ONE}), and "recorded", a list of two sessions with "u_t", "c", "z_alpha" and "z_beta" as decimal text. oracle.commit(str(u_t)) sends your commitment and returns the challenge c as decimal text, a number from 0 to q − 1. You may commit once. Return [[str(z_alpha), str(z_beta)]].`;

export const reusedNonce: StudentExercise<Response[]> = {
  id: 'zk-reused-nonce',
  label: 'Two answers for one commitment (reused nonce)',
  description:
    'The owner’s random number generator failed: two of the owner’s recorded sessions used the same nonce, so they start with the same commitment. Learn the secret pair from them. Then pass a session whose challenge comes from 0 to q − 1.',
  inputHint:
    'Return a list with one response for the one round: [[str(z_alpha), str(z_beta)]]. Both numbers are decimal text from 0 to q − 1. Return a list, not a tuple.',
  apiHint: REUSED_API,
  metric: {
    kind: 'forgery',
    explanation:
      'Success is the share of fresh games in which the lab’s verifier accepted your session, although your program never received the secret pair. The result is about this lab’s setup, where the owner reused a nonce. It says nothing about any real identification system.',
  },
  card: {
    construction:
      'Okamoto identification as in Exhibit 07. The numbers p, q, g and h are public. The owner knows the secret pair (α, β), and the public statement is u = g^α h^β mod p. The owner commits to a random nonce (α_t, β_t) with u_t = g^α_t h^β_t mod p and answers a challenge c with α_z = α_t + c·α and β_z = β_t + c·β (mod q).',
    game:
      'You receive u and two recorded sessions of the owner. They have the same u_t and two different challenges. Then you play one round yourself: you commit, the verifier draws c from 0 to q − 1, and you answer.',
    budget: `oracle.info() is free, and you may call it up to ${INFO_LIMIT} times. You may call oracle.commit() once. You return one response per game.`,
    predict:
      'Before you run anything, decide: how often can a prover win this round by guessing c? And what does the second recorded answer add to the first one?',
    notes: [
      'q is prime, so every number from 1 to q − 1 has an inverse mod q. In Python it is pow(x, -1, q).',
      'This is the “Rewind: answer again” step of Exhibit 07. Here a broken random number generator did it, not the verifier.',
      SEND_TEXT,
    ],
    links: [
      { href: RFC_8235, label: 'RFC 8235 (Schnorr), section 6: the same commitment used twice reveals the secret key' },
      OKAMOTO,
    ],
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter: reusedNonceStarter, apiHint: REUSED_API },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: reusedNonceSolution,
    title: 'Subtract the two answers',
    prediction:
      'Every fresh game is won: 100% success. A program that guesses the challenge wins about one game in q, which never happens in practice.',
    explanation:
      'Each recorded answer is z = nonce + c·secret (mod q), and both sessions used the same nonce. Subtract the second answer from the first: the nonce cancels, and z1 − z2 = (c1 − c2)·secret is left. Divide by c1 − c2, which is not 0, and you have α and β. Now the program answers like the owner: a new nonce for its own commitment, and then nonce + c·secret for whatever challenge comes.\n\nThis is the same calculation as “Rewind: answer again” in Exhibit 07. An honest owner draws a new nonce for every session. Then two sessions have different commitments, the nonces do not cancel, and the lab’s extractor refuses to work.',
  },
  createGame: () => createCheatingProverGame('reused-nonce'),
};

const ONE_BIT_API =
  `def forge(oracle) -> list. oracle.info() returns a dictionary: "p", "q", "g", "h" and "u" as decimal text, and "rounds" (${THREE}). oracle.commit(str(u_t)) sends the commitment of the next round and returns its challenge: the number 0 or 1. You may commit once per round, ${THREE} times in all. Return a list of ${THREE} pairs [str(z_alpha), str(z_beta)], in the order of the rounds.`;

export const oneBitChallenge: StudentExercise<Response[]> = {
  id: 'zk-one-bit-challenge',
  label: 'A one-bit challenge (guess and prepare)',
  description:
    `This verifier asks for ${THREE} rounds, and every challenge is 0 or 1. You have no secret and no recorded sessions. Get accepted anyway, and predict how often this works.`,
  inputHint:
    `Return a list with one response per round, ${THREE} in all: [[str(z_alpha), str(z_beta)], ...]. All numbers are decimal text from 0 to q − 1.`,
  apiHint: ONE_BIT_API,
  metric: {
    kind: 'forgery',
    explanation:
      `Success is the share of fresh games in which the verifier accepted all ${THREE} rounds, although your program never had the secret pair. For the best program this rate is the soundness error of ${THREE} rounds with one-bit challenges: the chance that a prover without the secret is accepted. The result is about this lab’s toy verifier. It says nothing about a real identification system.`,
  },
  card: {
    construction:
      `The same Okamoto check as in the first exercise, g^α_z h^β_z = u_t·u^c (mod p). But this verifier draws each challenge from 0 and 1 only, instead of from 0 to q − 1. A session has ${THREE} rounds, and every round must pass.`,
    game:
      `In each round you send u_t, and then the verifier tells you c. At the end you return the ${THREE} responses. You cannot change a commitment after you have seen its challenge, and you cannot commit again.`,
    budget: `oracle.info() is free, and you may call it up to ${INFO_LIMIT} times. You may call oracle.commit() ${THREE} times. You return ${THREE} responses per game.`,
    predict:
      `How likely is it that a prover without the secret passes one round? And all ${THREE}? Type your answer for ${THREE} rounds, as a percentage, into “My predicted success rate (%)” before you run.`,
    notes: [
      'In each round you choose three numbers: u_t, α_z and β_z. The verifier chooses only c, and only after it has seen u_t.',
      'Run at least 100 games. Beside your success rate, the page shows a 95% Wilson interval. In about 95 of 100 such experiments this interval contains the true rate.',
      SEND_TEXT,
    ],
    links: [
      { href: RFC_8235, label: 'RFC 8235 (Schnorr), section 6: without the key, a prover passes with probability 2^(−t) for a t-bit challenge' },
    ],
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter: oneBitStarter, apiHint: ONE_BIT_API },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: oneBitSolution,
    title: 'Guess the challenge, then build the commitment',
    prediction:
      `About 12.5 of 100 fresh games are won: (1/2)^${THREE} = 12.5%. Your own result changes a little from run to run.`,
    explanation:
      `Choose the response first, and a guess for c. Then solve the check for the commitment: u_t = g^α_z h^β_z · u^(−guess). If the verifier’s c equals your guess, the check holds. If not, you cannot find a response that saves the round: with answers to both challenges of one commitment you could calculate a secret pair for u, as in the first exercise. So each round is passed with probability 1/2, and all ${THREE} rounds with (1/2)^${THREE} = 1/8.\n\nThe guess does not have to be random. A prover that commits to g^a h^b and answers (a, b) is prepared for c = 0, and it also wins 1/8 of the games. Even a program that always sends u_t = 1 = g^0 h^0 and answers (0, 0) is such a prover. The fix is a large challenge space. With c from 0 to q − 1, as in the first exercise and in Exhibit 07, a guess is right about once in q tries. Paste this program into the first exercise to see it lose.`,
  },
  createGame: () => createCheatingProverGame('one-bit-challenge'),
};

const QUICK_REFERENCE_RETURN =
  'In this lab, <code>forge(oracle)</code> returns a list with one response per round. A response is a pair of decimal texts: <code>return [[str(z_alpha), str(z_beta)]]</code> for one round.';
const QUICK_REFERENCE_NUMBERS =
  'Big numbers travel as decimal text: <code>p = int(info["p"])</code> reads one, <code>str(u_t)</code> writes one. <code>pow(x, -1, q)</code> is the inverse of x mod q.';

export function mountZkProofChallenge(panel: HTMLElement): StudentWorkspace {
  panel.classList.add('student-workspace');
  return mountStudentWorkspace(panel, {
    exercises: [reusedNonce, oneBitChallenge],
    kind: 'Forge',
    level: 'Advanced',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Pass the lab’s Okamoto identification without the secret, and predict how often this works.',
    intro:
      'Exhibit 07 rewinds an Okamoto proof and runs a GQ cheater for you. Now you play a prover who does not know the secret, and you write that prover yourself in Python. In the first exercise the owner used one nonce twice (a nonce is a random number that must be used only once), and two of the owner’s answers give the secret away. In the second exercise the challenges have only one bit, so you can prepare an answer for a guess.',
    rules:
      'Every game makes a new secret pair (α, β) and its public statement u = g^α h^β mod p, in the 2048-bit group 14 of RFC 3526. Your program never sees the pair. In every round you send a commitment u_t with oracle.commit, and the verifier draws its challenge c after that. At the end your program returns one response (α_z, β_z) per round, written z_alpha and z_beta in Python. The lab’s own verifier from Exhibit 07 checks every round: g^α_z h^β_z = u_t·u^c (mod p). You win a game when your program committed to every round and the verifier accepted every round. An exception, a wrong return type, a call over a limit or a timeout stops the run as an error. It is never counted as a win.',
    runtimeHint:
      'Every game starts your program again from the beginning, with a new secret pair. Your Python runs inside this page, in a separate worker. A program that needs more than 4 seconds for one game is stopped, and the next run starts clean. Each round needs a few powers of 2048-bit numbers, so 100 games take some time.',
    traceHint:
      'This shows the public values that your program received, each commitment that it sent and the challenge that came back. The secret pair is never shown to your program.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Run the starter of the first exercise. Compare the two recorded sessions and write down what they have in common.',
        'Write the first attack. Explain in one sentence why the nonce cancels.',
        'In the second exercise, write down your predicted success rate first. Run 100 games and check whether your prediction lies inside the Wilson interval.',
        'Change your program so that it always guesses 0. Measure again and explain why the rate stays the same.',
        'Paste your second program into the first exercise and run it. How many rounds with one-bit challenges would protect as well as one challenge from 0 to q − 1? Calculate this.',
      ],
      handIn: 'Hand in your two programs, the exported results with your prediction, and your answers to steps 2, 4 and 5.',
    },
    defaultTrials: 10,
    maxTrials: 200,
    pythonKit: { href: 'zk-proof-lab-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'zk-proof-lab-challenge.json',
    onMount: (mounted) => {
      // The shared quick reference says that forge() returns a message and a tag. In this lab it returns a list.
      for (const item of mounted.querySelectorAll('#student-python-reference li')) {
        const text = item.textContent ?? '';
        if (text.includes('return annotation')) item.innerHTML = QUICK_REFERENCE_RETURN;
        else if (text.includes('byte format on the card')) item.innerHTML = QUICK_REFERENCE_NUMBERS;
      }
    },
  });
}
