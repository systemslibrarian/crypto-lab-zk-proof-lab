# ZK Proof Lab Python kit

This kit plays the same games as the
[Challenge on the page](https://systemslibrarian.github.io/crypto-lab-zk-proof-lab/#challenge),
on your own computer. You need Python 3.10 or newer. There is nothing to install.

## Start here

1. Open `starters/reused_nonce.py` and read it. It already reads the public values for you.
2. Run it. It answers with zeros, so it wins no games yet.

   ```sh
   python3 run_game.py starters/reused_nonce.py
   ```

3. Change the program until it wins every game. Then work on `starters/one_bit_challenge.py`. In that
   exercise no program without the secret wins every game: aim for the success rate that you predicted.

On Windows, type `py` instead of `python3`.

## The protocol

Both exercises use the Okamoto identification protocol of Exhibit 07, in the 2048-bit group 14 of
RFC 3526. The numbers p, q, g and h are public. The owner has a secret pair (alpha, beta), and the
public statement is `u = g^alpha * h^beta mod p`. Every game makes a new secret pair. Your program
never sees it.

One round has three steps:

1. You send a commitment `u_t` with `oracle.commit(str(u_t))`.
2. The verifier chooses the challenge `c` at random, after your commitment has arrived, and
   `oracle.commit` returns it.
3. At the end, your program returns the response `(z_alpha, z_beta)` of every round.

The verifier accepts a round when `g^z_alpha * h^z_beta == u_t * u^c (mod p)`, `u_t` lies in the
group of order q, and `z_alpha` and `z_beta` are numbers from 0 to q - 1. The honest owner picks a
random nonce `(a, b)`, sends `u_t = g^a * h^b mod p`, and answers `z_alpha = a + c * alpha`,
`z_beta = b + c * beta` (mod q).

## The two exercises

| File | Your program receives | The verifier |
| --- | --- | --- |
| `reused_nonce.py` | the public values and two recorded sessions of the owner | 1 round, c from 0 to q - 1 |
| `one_bit_challenge.py` | the public values | 3 rounds, c is 0 or 1 |

`oracle.info()` returns a dictionary with `"p"`, `"q"`, `"g"`, `"h"` and `"u"` as decimal text, and
`"rounds"` as a number. In `reused_nonce.py` it also has `"recorded"`: a list of two dictionaries with
`"u_t"`, `"c"`, `"z_alpha"` and `"z_beta"`, all decimal text. The owner made both sessions with the
same nonce. You may call `oracle.info()` up to 8 times per game.

`oracle.commit(u_t)` takes your commitment as decimal text: digits 0 to 9 only, at most 617 of them,
a number from 1 to p - 1. You may call it once for every round and no more. In `reused_nonce.py` it
returns the challenge as decimal text. In `one_bit_challenge.py` it returns the number 0 or 1. Use
`int(...)` for both.

`forge(oracle)` returns a list with one response per round, in order. A response is a pair of
decimal texts: `[[str(z_alpha), str(z_beta)]]` for one round. Return a list, not a tuple.

Send every big number as decimal text with `str(...)`. A Python int above 2^53 - 1 cannot travel to
the page, so `run_game.py` stops with "The number ... is too large to send". That message suggests
bytes, but this game wants decimal text.

You win a game when your program committed to every round and the verifier accepted every round.
A wrong type, a wrong number or a call over a limit ends the game as an error. It is never counted
as a win.

Before you run the second exercise, predict how often you will win. `run_game.py` prints what
happened in each game, then your success rate with a 95% interval. Add `--trials 100` to play
more games.

As on the page, your program runs in its own Python process and gets only the methods of the oracle.
The secret values stay in the other process. Your program may use 4 seconds for each game. An error, a
broken rule or more time than that ends the whole run, and the stopped game is not a win and not a loss.

## What is in the kit

- `starters/`: programs for you to finish.
- `solutions/`: one worked answer for each exercise. Try it yourself first.
- `oracle.py`: the protocol, the verifier and the rules of the game.
- `run_game.py`: plays the games and counts the wins.
- `labkit/separate_process.py`: runs your program in its own process.
- `labkit/`: small helper functions. You do not need to read them.
- `tests/` and `fixtures/`: checks for the kit itself. Run them with
  `python3 -m unittest discover -s tests`.

The verifier here is a small teaching program in a real group. It says nothing about any real
identification system.
