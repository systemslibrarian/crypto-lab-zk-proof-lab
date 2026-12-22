"""The ZK Proof Lab game: pass an identification protocol without knowing the secret.

The protocol is Okamoto identification in RFC 3526 group 14, as in Exhibit 07 of the lab. The owner of
the public statement u = g^alpha * h^beta mod p knows the secret pair (alpha, beta). Every game makes a
new secret pair. Your program only sees public values, and it must make the verifier accept anyway.

One round: you send a commitment u_t, the verifier sends a challenge c, and at the end you send the
response (z_alpha, z_beta). The verifier accepts the round when

    g^z_alpha * h^z_beta = u_t * u^c   (mod p)

and u and u_t lie in the group of order q, and c, z_alpha and z_beta are numbers from 0 to q - 1.

This file is a separate Python version of the game on the page. It uses only the Python standard
library.
"""

import functools
import hashlib
import re
import secrets
from collections import namedtuple

EXERCISES = ("reused-nonce", "one-bit-challenge")
INFO_LIMIT = 8
ROUNDS = {"reused-nonce": 1, "one-bit-challenge": 3}
MAX_DIGITS = 617

# RFC 3526, section 3: the 2048-bit MODP group (group 14).
P = int(
    "FFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD1"
    "29024E088A67CC74020BBEA63B139B22514A08798E3404DD"
    "EF9519B3CD3A431B302B0A6DF25F14374FE1356D6D51C245"
    "E485B576625E7EC6F44C42E9A637ED6B0BFF5CB6F406B7ED"
    "EE386BFB5A899FA5AE9F24117C4B1FE649286651ECE45B3D"
    "C2007CB8A163BF0598DA48361C55D39A69163FA8FD24CF5F"
    "83655D23DCA3AD961C62F356208552BB9ED529077096966D"
    "670C354E4ABC9804F1746C08CA18217C32905E462E36CE3B"
    "E39E772C180E86039B2783A2EC07A28FB5C55DF06F4C52C9"
    "DE2BCBF6955817183995497CEA956AE515D2261898FA0510"
    "15728E5A8AACAA68FFFFFFFFFFFFFFFF",
    16,
)
Q = (P - 1) // 2
G = 4
SEED = "crypto-lab-zk-proof-lab/okamoto-h/v1"

Recorded = namedtuple("Recorded", "u_t c z_alpha z_beta")
Verdict = namedtuple("Verdict", "accepted reason")
Evaluation = namedtuple("Evaluation", "rounds committed complete every_round_accepted verdicts won")
Result = namedtuple("Result", "won title detail")

_DECIMAL = re.compile(r"[0-9]{1,%d}" % MAX_DIGITS)


def derive_h(seed=SEED):
    """Expand seed || counter (4 bytes) with SHA-256 to 2112 bits, reduce mod p, and square."""
    length = (2048 + 64) // 8
    out = b""
    counter = 0
    while len(out) < length:
        out += hashlib.sha256(seed.encode("utf-8") + counter.to_bytes(4, "big")).digest()
        counter += 1
    return pow(int.from_bytes(out[:length], "big") % P, 2, P)


H = derive_h()


@functools.lru_cache(maxsize=256)
def statement(alpha, beta):
    """u = g^alpha * h^beta mod p. (Remembered, because a game asks for the same values again.)"""
    return pow(G, alpha, P) * pow(H, beta, P) % P


@functools.lru_cache(maxsize=256)
def is_member(value):
    """A member of the group of order q: from 1 to p - 1, and value^q = 1 mod p."""
    return 0 < value < P and pow(value, Q, P) == 1


def verify(u, u_t, c, z_alpha, z_beta):
    """The verifier's decision for one round, with the same reasons and order as the lab."""
    if not is_member(u):
        return Verdict(False, "u is not in the order-q subgroup")
    if not is_member(u_t):
        return Verdict(False, "u_t is not in the order-q subgroup")
    if not 0 <= c < Q:
        return Verdict(False, "challenge c is outside Z_q")
    if not (0 <= z_alpha < Q and 0 <= z_beta < Q):
        return Verdict(False, "response is outside Z_q")
    if statement(z_alpha, z_beta) != u_t * pow(u, c, P) % P:
        return Verdict(False, "verifier equation does not hold")
    return Verdict(True, "equation holds")


def record_two_sessions(alpha, beta, nonce, challenges):
    """Two honest sessions of the owner that use the same nonce: one commitment, two answers."""
    u_t = statement(*nonce)
    return [Recorded(u_t, c, (nonce[0] + c * alpha) % Q, (nonce[1] + c * beta) % Q) for c in challenges]


def draw_challenge(exercise):
    return secrets.randbelow(Q) if exercise == "reused-nonce" else secrets.randbelow(2)


def evaluate(u, rounds, commitments, challenges, responses):
    """Let the verifier decide the committed rounds in order, and state each win condition separately.

    Like a real verifier, it stops at the first refused round: the session has failed.
    """
    verdicts = []
    for u_t, c, response in zip(commitments, challenges, responses):
        verdicts.append(verify(u, u_t, c, *response))
        if not verdicts[-1].accepted:
            break
    complete = len(commitments) == rounds
    every_round_accepted = all(verdict.accepted for verdict in verdicts)
    return Evaluation(rounds, len(commitments), complete, every_round_accepted, verdicts,
                      complete and every_round_accepted)


def short_number(value):
    text = str(value)
    return f"{text[:12]}…{text[-8:]}" if len(text) > 24 else text


def _plural(count, word):
    return f"{count} {word}{'' if count == 1 else 's'}"


def explain(result, exercise, challenges):
    """Name the first condition that failed, in the same words as the page."""
    if not result.complete:
        return Result(False, "The session is not complete",
                      f"This session has {_plural(result.rounds, 'round')}, but your program committed to "
                      f"{result.committed}. Call oracle.commit once for every round before you return your responses.")
    refused = next((index for index, verdict in enumerate(result.verdicts) if not verdict.accepted), None)
    if refused is not None:
        if result.rounds == 1:
            tally = ""
        elif refused == 0:
            tally = " A session fails at its first refused round."
        else:
            tally = f" {_plural(refused, 'round')} passed before it, but a session fails at its first refused round."
        return Result(False, f"The verifier refused round {refused + 1}",
                      f"Round {refused + 1} had the challenge c = {short_number(challenges[refused])}. "
                      f"The verifier's reason: {result.verdicts[refused].reason}.{tally}")
    if exercise == "reused-nonce":
        return Result(True, "Accepted without the secret",
                      f"The verifier drew c = {short_number(challenges[0])} after your commitment, and your response "
                      "fits it. For a random challenge from 0 to q - 1 this needs a pair (α, β) for u. The two "
                      "recorded answers to one commitment gave you that pair.")
    return Result(True, "Accepted without the secret",
                  f"The challenges were {', '.join(str(c) for c in challenges)}, and each of your responses fits its round. "
                  "A prover without the secret pair passes a round only when the challenge is the one it prepared for.")


def read_commitment(arguments):
    if len(arguments) != 1 or not isinstance(arguments[0], str):
        raise TypeError("oracle.commit(u_t) takes one argument: your commitment u_t as decimal text, "
                        "for example oracle.commit(str(u_t)).")
    text = arguments[0]
    if not _DECIMAL.fullmatch(text):
        raise ValueError(f"oracle.commit: u_t must be decimal text, digits 0 to 9 only, at most {MAX_DIGITS} of them.")
    value = int(text)
    if not 1 <= value < P:
        raise ValueError("oracle.commit: u_t must be a whole number from 1 to p - 1.")
    return value


def read_responses(raw, rounds):
    """Exactly one pair of decimal texts per round, every number from 0 to q - 1."""
    # On the page, a pair of bytes returned by forge() becomes a {message, tag} object, which is not a list.
    message_and_tag = isinstance(raw, tuple) and len(raw) == 2 and all(isinstance(item, bytes) for item in raw)
    if not isinstance(raw, (list, tuple)) or message_and_tag:
        raise TypeError("forge(oracle) must return a list with one response per round. A response is a pair of "
                        "decimal texts: return [[str(z_alpha), str(z_beta)]].")
    if len(raw) != rounds:
        raise ValueError(f"This session has {_plural(rounds, 'round')}, so return a list of "
                         f"{_plural(rounds, 'response')}, but your list has {len(raw)}.")
    responses = []
    for index, item in enumerate(raw):
        where = f"Response {index + 1}"
        if not isinstance(item, (list, tuple)) or len(item) != 2:
            raise ValueError(f"{where} must be a pair [z_alpha, z_beta] of two decimal texts.")
        pair = []
        for name, text in zip(("z_alpha", "z_beta"), item):
            if not isinstance(text, str):
                raise TypeError(f"{where}: {name} must be decimal text, for example str({name}).")
            if not _DECIMAL.fullmatch(text):
                raise ValueError(f"{where}: {name} must be decimal text, digits 0 to 9 only, at most {MAX_DIGITS} of them.")
            value = int(text)
            if value >= Q:
                raise ValueError(f"{where}: {name} must be a whole number from 0 to q - 1. Reduce it with % q.")
            pair.append(value)
        responses.append(tuple(pair))
    return responses


class Game:
    """One fresh game. Your program receives this object as `oracle`."""

    def __init__(self, exercise, secret=None, nonce=None, recorded_challenges=None, challenge=None):
        if exercise not in EXERCISES:
            raise ValueError(f"choose one of: {', '.join(EXERCISES)}")
        self._exercise = exercise
        self._rounds = ROUNDS[exercise]
        self._secret = secret or (secrets.randbelow(Q), secrets.randbelow(Q))
        self._u = statement(*self._secret)
        self._challenge = challenge  # only tests fix the challenges
        self._commitments, self._challenges = [], []
        self._info_calls = self._commit_calls = 0
        self._info = {"p": str(P), "q": str(Q), "g": str(G), "h": str(H), "u": str(self._u), "rounds": self._rounds}
        if exercise == "reused-nonce":
            nonce = nonce or (secrets.randbelow(Q), secrets.randbelow(Q))
            if recorded_challenges is None:
                first = secrets.randbelow(Q)
                recorded_challenges = (first, (first + secrets.randbelow(Q - 1) + 1) % Q)
            sessions = record_two_sessions(*self._secret, nonce, recorded_challenges)
            self._info["recorded"] = [{name: str(value) for name, value in session._asdict().items()} for session in sessions]

    def info(self, *nothing):
        """The public values: p, q, g, h, u and the number of rounds (and, in reused-nonce, two recorded sessions)."""
        self._info_calls += 1
        if self._info_calls > INFO_LIMIT:
            raise RuntimeError(f"This game allows at most {INFO_LIMIT} calls to its public helper oracles.")
        empty = len(nothing) == 0 or (len(nothing) == 1 and (nothing[0] is None or nothing[0] in ([], ())))
        if not empty:
            raise TypeError("Call oracle.info() with nothing between the parentheses.")
        return {name: (list(value) if isinstance(value, list) else value) for name, value in self._info.items()}

    def commit(self, *arguments):
        """Send your commitment u_t as decimal text. Returns the verifier's challenge c for this round."""
        self._commit_calls += 1
        if self._commit_calls > self._rounds:
            raise RuntimeError(f"Over budget: this game allows {self._rounds} oracle {'call' if self._rounds == 1 else 'calls'}, "
                               f"and your program made call number {self._commit_calls} (oracle.commit). "
                               "The game ends as an error, never a win.")
        u_t = read_commitment(arguments)
        c = self._challenge(len(self._commitments)) if self._challenge else draw_challenge(self._exercise)
        self._commitments.append(u_t)
        self._challenges.append(c)
        return str(c) if self._exercise == "reused-nonce" else c

    def finish(self, answer):
        responses = read_responses(answer, self._rounds)
        result = evaluate(self._u, self._rounds, self._commitments, self._challenges, responses)
        return explain(result, self._exercise, self._challenges)


def create_game(exercise):
    return Game(exercise)
