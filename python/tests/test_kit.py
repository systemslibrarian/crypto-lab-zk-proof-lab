"""Checks for the take-home kit. Run from this folder's parent: python3 -m unittest discover -s tests"""

import io
import json
import subprocess
import sys
import types
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.dont_write_bytecode = True

import oracle  # noqa: E402
import run_game  # noqa: E402

FIXTURE = json.loads((ROOT / "fixtures" / "cheating-prover.json").read_text(encoding="utf-8"))
SECRET = (int(FIXTURE["witness"]["alpha"]), int(FIXTURE["witness"]["beta"]))
NONCE = (int(FIXTURE["nonce"]["alpha"]), int(FIXTURE["nonce"]["beta"]))
RECORDED_CHALLENGES = tuple(int(session["c"]) for session in FIXTURE["recorded"])
U = int(FIXTURE["u"])
Z = (int(FIXTURE["simulated"]["z_alpha"]), int(FIXTURE["simulated"]["z_beta"]))


def program(path, *changes):
    """Load a program of the kit, with some of its text replaced."""
    text = (ROOT / path).read_text(encoding="utf-8")
    for before, after in changes:
        assert text.count(before) == 1, before
        text = text.replace(before, after)
    space = {}
    exec(compile(text, str(path), "exec"), space)
    return space["forge"]


def body(source):
    """A short program with the exercise's entry point."""
    space = {}
    exec("import secrets\n\ndef forge(oracle) -> list:\n" + "".join(f"    {line}\n" for line in source.splitlines()), space)
    return space["forge"]


def prepared(guess, z=Z):
    """A commitment that fits one guessed challenge: u_t = g^z_alpha h^z_beta u^(-guess)."""
    return oracle.statement(*z) * pow(pow(U, guess, oracle.P), -1, oracle.P) % oracle.P


def play(forge, game):
    """Play one game the way run_game.py does, but with a game that the test made."""
    with mock.patch.object(oracle, "create_game", lambda exercise: game):
        return run_game.play(forge, game._exercise)


def wins(forge, exercise, games):
    return sum(run_game.play(forge, exercise).won for _ in range(games))


class ProtocolTests(unittest.TestCase):
    def test_values_computed_outside_the_kit_are_reproduced(self):
        self.assertEqual(format(oracle.P, "x"), FIXTURE["p_hex"])
        self.assertEqual([str(oracle.P), str(oracle.Q), str(oracle.G), str(oracle.H)],
                         [FIXTURE["p"], FIXTURE["q"], FIXTURE["g"], FIXTURE["h"]])
        self.assertEqual(oracle.SEED, FIXTURE["seed"])
        self.assertEqual(oracle.MAX_DIGITS, len(FIXTURE["p"]))
        self.assertEqual(str(oracle.statement(*SECRET)), FIXTURE["u"])
        sessions = oracle.record_two_sessions(*SECRET, NONCE, RECORDED_CHALLENGES)
        self.assertEqual([{name: str(value) for name, value in session._asdict().items()} for session in sessions],
                         FIXTURE["recorded"])
        live = FIXTURE["live"]
        self.assertEqual(oracle.verify(U, int(live["u_t"]), int(live["c"]), int(live["z_alpha"]), int(live["z_beta"])),
                         (True, "equation holds"))
        for guess, expected in FIXTURE["simulated"]["prepared_for"].items():
            self.assertEqual(prepared(int(guess)), int(expected["u_t"]))
            self.assertEqual(oracle.verify(U, int(expected["u_t"]), 0, *Z).accepted, expected["accepted_for_c0"])
            self.assertEqual(oracle.verify(U, int(expected["u_t"]), 1, *Z).accepted, expected["accepted_for_c1"])

    def test_the_verifier_gives_the_reasons_of_the_lab_in_its_order(self):
        member, outside = int(FIXTURE["live"]["u_t"]), int(FIXTURE["not_a_member"])
        self.assertEqual(oracle.verify(outside, member, 0, 0, 0).reason, "u is not in the order-q subgroup")
        self.assertEqual(oracle.verify(U, outside, 0, 0, 0).reason, "u_t is not in the order-q subgroup")
        self.assertEqual(oracle.verify(U, member, oracle.Q, 0, 0).reason, "challenge c is outside Z_q")
        self.assertEqual(oracle.verify(U, member, 0, oracle.Q, 0).reason, "response is outside Z_q")
        self.assertEqual(oracle.verify(U, member, 0, 0, 0).reason, "verifier equation does not hold")


class ExerciseTests(unittest.TestCase):
    def setUp(self):
        # The starters print what they received. Keep the test output short.
        quiet = mock.patch("sys.stdout", io.StringIO())
        quiet.start()
        self.addCleanup(quiet.stop)

    def test_the_extraction_wins_and_forgetting_the_nonce_loses(self):
        solution = program("solutions/reused_nonce.py")
        self.assertEqual(wins(solution, "reused-nonce", 2), 2)
        control = program(
            "solutions/reused_nonce.py",
            ('dz_alpha = int(first["z_alpha"]) - int(second["z_alpha"])', 'dz_alpha = int(first["z_alpha"])'),
            ('dz_beta = int(first["z_beta"]) - int(second["z_beta"])', 'dz_beta = int(first["z_beta"])'),
            ("dc = c1 - c2", "dc = c1"),
        )
        result = run_game.play(control, "reused-nonce")
        self.assertEqual((result.won, result.title), (False, "The verifier refused round 1"))
        self.assertEqual(wins(program("starters/reused_nonce.py"), "reused-nonce", 1), 0)
        # The guess of the second exercise is stopped by a challenge from 0 to q - 1.
        self.assertEqual(wins(program("solutions/one_bit_challenge.py"), "reused-nonce", 1), 0)

    def test_a_prepared_guess_wins_for_exactly_one_of_the_eight_challenge_sequences(self):
        guesses = (1, 0, 1)
        commitments = [str(prepared(guess)) for guess in guesses]
        won = []
        for sequence in range(8):
            challenges = [(sequence >> bit) & 1 for bit in range(3)]
            game = oracle.Game("one-bit-challenge", secret=SECRET, challenge=lambda round, c=challenges: c[round])
            self.assertEqual([game.commit(u_t) for u_t in commitments], challenges)
            won.append(game.finish([[str(Z[0]), str(Z[1])]] * 3).won)
        self.assertEqual(won, [list(guesses) == [(s >> bit) & 1 for bit in range(3)] for s in range(8)])
        self.assertEqual(sum(won), 1)

    def test_after_a_wrong_guess_a_passing_response_exists_but_needs_the_secret(self):
        u_t = prepared(0)
        shifted = tuple((z + secret) % oracle.Q for z, secret in zip(Z, SECRET))
        self.assertFalse(oracle.verify(U, u_t, 1, *Z).accepted)
        self.assertTrue(oracle.verify(U, u_t, 1, *shifted).accepted)
        # So the worked program may not say that there is no such response.
        text = (ROOT / "solutions" / "one_bit_challenge.py").read_text(encoding="utf-8")
        self.assertIn("If not, you cannot find a response that passes.", text)
        self.assertNotIn("no response", text.lower())

    def test_the_worked_program_wins_when_its_guesses_are_right(self):
        fake = types.ModuleType("secrets")
        fake.randbelow = lambda n: 1 if n == 2 else 12345  # every guess is 1
        with mock.patch.dict(sys.modules, {"secrets": fake}):
            solution = program("solutions/one_bit_challenge.py")
        right = play(solution, oracle.Game("one-bit-challenge", challenge=lambda round: 1))
        self.assertEqual((right.won, right.title), (True, "Accepted without the secret"))
        wrong = play(solution, oracle.Game("one-bit-challenge", challenge=lambda round: [1, 0, 1][round]))
        self.assertEqual((wrong.won, wrong.title), (False, "The verifier refused round 2"))
        self.assertIn("1 round passed before it, but a session fails at its first refused round.", wrong.detail)
        # The starter answers with numbers that it did not prepare: it passes no round.
        starter = play(program("starters/one_bit_challenge.py"), oracle.Game("one-bit-challenge", challenge=lambda round: 0))
        self.assertEqual(starter.title, "The verifier refused round 1")
        # The worked program with its prepared answer replaced by new random numbers.
        control = program("solutions/one_bit_challenge.py", (
            "responses.append([str(z_alpha), str(z_beta)])",
            "responses.append([str(secrets.randbelow(q)), str(secrets.randbelow(q))])"))
        self.assertEqual(play(control, oracle.Game("one-bit-challenge", challenge=lambda round: 1)).title, "The verifier refused round 1")

    def test_every_game_draws_a_new_secret_nonce_and_challenges(self):
        first, second = oracle.Game("reused-nonce"), oracle.Game("reused-nonce")
        a, b = first.info(), second.info()
        self.assertNotEqual(a["u"], b["u"])
        self.assertEqual(a["recorded"][0]["u_t"], a["recorded"][1]["u_t"])
        self.assertNotEqual(a["recorded"][0]["u_t"], b["recorded"][0]["u_t"])
        self.assertNotEqual(a["recorded"][0]["c"], a["recorded"][1]["c"])
        self.assertNotEqual(first.commit("4"), second.commit("4"))
        self.assertNotEqual(oracle.Game("one-bit-challenge").info()["u"], oracle.Game("one-bit-challenge").info()["u"])
        bits = {oracle.Game("one-bit-challenge").commit("4") for _ in range(20)}
        self.assertEqual(bits, {0, 1})

    def test_info_discloses_the_public_values_only(self):
        game = oracle.Game("reused-nonce", secret=SECRET, nonce=NONCE, recorded_challenges=RECORDED_CHALLENGES)
        shared = {name: FIXTURE[name] for name in ("p", "q", "g", "h", "u")}
        self.assertEqual(game.info(), {**shared, "rounds": 1, "recorded": FIXTURE["recorded"]})
        self.assertEqual(oracle.Game("one-bit-challenge", secret=SECRET).info(), {**shared, "rounds": 3})
        oracle_view, _ = run_game.open_oracle(game)
        self.assertEqual(repr(oracle_view), "<oracle: commit, info>")


class RuleTests(unittest.TestCase):
    def test_each_win_condition_on_its_own(self):
        fits = prepared(1)
        def conditions(commitments, challenges, rounds=3):
            result = oracle.evaluate(U, rounds, commitments, challenges, [Z] * 3)
            return result.complete, result.every_round_accepted, result.won
        self.assertEqual(conditions([fits] * 3, [1, 1, 1]), (True, True, True))
        self.assertEqual(conditions([fits] * 2, [1, 1]), (False, True, False))
        self.assertEqual(conditions([fits] * 3, [1, 1, 0]), (True, False, False))
        self.assertEqual(conditions([], [], 1), (False, True, False))
        # Like the page, the verifier stops at the first refused round.
        stopped = oracle.evaluate(U, 3, [fits] * 3, [1, 0, 1], [Z] * 3)
        self.assertEqual([verdict.accepted for verdict in stopped.verdicts], [True, False])

    def test_the_explanations_use_the_words_of_the_page(self):
        fits = prepared(1)
        def explain(exercise, commitments, challenges):
            rounds = oracle.ROUNDS[exercise]
            result = oracle.evaluate(U, rounds, commitments, challenges, [Z] * rounds)
            return ": ".join(oracle.explain(result, exercise, challenges)[1:])
        self.assertEqual(explain("one-bit-challenge", [fits], [1]),
                         "The session is not complete: This session has 3 rounds, but your program committed to 1. "
                         "Call oracle.commit once for every round before you return your responses.")
        self.assertEqual(explain("one-bit-challenge", [fits] * 3, [1, 0, 1]),
                         "The verifier refused round 2: Round 2 had the challenge c = 0. The verifier's reason: "
                         "verifier equation does not hold. 1 round passed before it, but a session fails at its first refused round.")
        self.assertEqual(explain("one-bit-challenge", [fits] * 3, [0, 1, 1]).split(". ")[-1],
                         "A session fails at its first refused round.")
        self.assertIn("2 rounds passed before it", explain("one-bit-challenge", [fits] * 3, [1, 1, 0]))
        self.assertEqual(explain("one-bit-challenge", [fits] * 3, [1, 1, 1]),
                         "Accepted without the secret: The challenges were 1, 1, 1, and each of your responses fits its round. "
                         "A prover without the secret pair passes a round only when the challenge is the one it prepared for.")
        c = int(FIXTURE["live"]["c"])
        self.assertEqual(oracle.short_number(c), f"{FIXTURE['live']['c'][:12]}…{FIXTURE['live']['c'][-8:]}")
        self.assertEqual(explain("reused-nonce", [fits], [c]),
                         f"The verifier refused round 1: Round 1 had the challenge c = {oracle.short_number(c)}. "
                         "The verifier's reason: verifier equation does not hold.")

    def test_wrong_answers_and_wrong_numbers_are_refused(self):
        q = str(oracle.Q)
        self.assertEqual(oracle.read_responses([["0", str(oracle.Q - 1)]], 1), [(0, oracle.Q - 1)])
        self.assertEqual(oracle.read_responses((("1", "2"), ["3", "4"], ("5", "6")), 3), [(1, 2), (3, 4), (5, 6)])
        cases = [
            ("1", 1, "must return a list with one response per round"),
            ({"responses": []}, 1, "must return a list with one response per round"),
            ((b"1", b"2"), 1, "must return a list with one response per round"),
            ([], 1, "This session has 1 round, so return a list of 1 response, but your list has 0."),
            ([["1", "2"]], 3, "This session has 3 rounds, so return a list of 3 responses, but your list has 1."),
            ([["1", "2"]] * 4, 3, "your list has 4"),
            (["1", "2"], 2, "Response 1 must be a pair [z_alpha, z_beta] of two decimal texts."),
            ([["1", "2", "3"]], 1, "Response 1 must be a pair"),
            ([[1, "2"]], 1, "Response 1: z_alpha must be decimal text, for example str(z_alpha)."),
            ([["1", None]], 1, "Response 1: z_beta must be decimal text, for example str(z_beta)."),
            ([["-1", "2"]], 1, "Response 1: z_alpha must be decimal text, digits 0 to 9 only, at most 617 of them."),
            ([["٣", "2"]], 1, "digits 0 to 9 only"),
            ([["1", "9" * 618]], 1, "z_beta must be decimal text, digits 0 to 9 only"),
            ([[q, "2"]], 1, "Response 1: z_alpha must be a whole number from 0 to q - 1. Reduce it with % q."),
        ]
        for answer, rounds, message in cases:
            with self.subTest(answer=str(answer)[:30]):
                with self.assertRaises((TypeError, ValueError)) as caught:
                    oracle.read_responses(answer, rounds)
                self.assertIn(message, str(caught.exception))

    def test_commitments_must_be_decimal_text_from_1_to_p_minus_1(self):
        self.assertEqual(oracle.read_commitment(("0004",)), 4)
        for arguments in [(), (4,), ("1", "2"), (["4"],), (b"4",)]:
            with self.assertRaisesRegex(TypeError, r"takes one argument: your commitment u_t as decimal text"):
                oracle.read_commitment(arguments)
        for text in ["", "-4", " 4", "4.0", "0x4", "٤", "9" * 618]:
            with self.assertRaisesRegex(ValueError, "digits 0 to 9 only, at most 617 of them"):
                oracle.read_commitment((text,))
        for text in ["0", str(oracle.P), "9" * 617]:
            with self.assertRaisesRegex(ValueError, "from 1 to p - 1"):
                oracle.read_commitment((text,))

    def test_limits_end_the_game_even_when_the_program_catches_the_error(self):
        game = oracle.Game("one-bit-challenge")
        for _ in range(oracle.INFO_LIMIT):
            game.info()
        with self.assertRaisesRegex(RuntimeError, "at most 8 calls to its public helper oracles"):
            game.info()
        for nothing in [(), (None,), ([],), ((),)]:
            oracle.Game("one-bit-challenge").info(*nothing)
        with self.assertRaisesRegex(TypeError, "nothing between the parentheses"):
            oracle.Game("one-bit-challenge").info("u")
        # Waiting for a good draw: a fourth commitment is over budget.
        redraw = body("info = oracle.info()\nfor _ in range(4):\n    oracle.commit('4')\nreturn [['1', '2']] * 3")
        with self.assertRaisesRegex(RuntimeError, r"Over budget: this game allows 3 oracle calls, and your program made call number 4 \(oracle\.commit\)"):
            run_game.play(redraw, "one-bit-challenge")
        caught = body("try:\n    oracle.commit(4)\nexcept TypeError:\n    pass\nreturn [['1', '2']]")
        with self.assertRaisesRegex(TypeError, "as decimal text"):
            run_game.play(caught, "reused-nonce")
        tuple_pair = body("oracle.commit('4')\nreturn ('1', '2')")
        with self.assertRaisesRegex(TypeError, r"tuple\[bytes, bytes\]"):
            run_game.play(tuple_pair, "reused-nonce")


class CommandTests(unittest.TestCase):
    def test_run_game_runs_as_a_command(self):
        done = subprocess.run([sys.executable, "-B", "run_game.py", "solutions/reused_nonce.py", "--trials", "2"],
                              cwd=ROOT, capture_output=True, text=True, timeout=120, check=True)
        self.assertIn("reused-nonce: 2/2 wins", done.stdout)


if __name__ == "__main__":
    unittest.main()
