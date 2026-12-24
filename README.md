# crypto-lab-zk-proof-lab

## What It Is

ZK Proof Lab is an interactive educational demo for zero-knowledge proof workflows. Six of the eight exhibits use cryptographically real primitives in the browser: the `Graph 3-Coloring ZKP` commits every region with real Web Crypto SHA-256; `Schnorr Identification`, `Fiat-Shamir`, and `Beyond Schnorr` run exact modular arithmetic; `Hash Commit-Reveal` uses real SHA-256 commitments; and `Sum-Check and GKR` executes the sum-check interactive proof and a bounded GKR layer walk in exact prime-field arithmetic. `Beyond Schnorr` adds Okamoto representation proofs in the RFC 3526 2048-bit group and GQ RSA-root proofs over fresh 2048-bit WebCrypto moduli, alongside a clearly labelled p = 47 exhaustive model. `Sum-Check and GKR` is an interactive-proof and verifiable-computation lesson, not a zero-knowledge one: it says so on the page, and it is not a SNARK. The remaining two exhibits (`Ali Baba Cave`, `zk-SNARK intuition`) are clearly-labelled conceptual models. The lab addresses proving knowledge or correctness without disclosing the secret witness. It is teaching code, not an audited or constant-time cryptographic library.

The zero-knowledge property itself is exhibited rather than asserted. The Graph 3-Coloring page carries an **extractor bench** that lets you attack the hiding claim and watch what the attack actually returns. Attack 1 is a bounded brute-force preimage search that hashes ~200,000 candidate `(colour, nonce)` openings with real Web Crypto SHA-256 against the digests the page just published; it recovers nothing, and reports the fraction of the keyspace that budget covered (~2e-34) alongside the average cost of a real break (~5e38 hashes), so the failure reads as a measurement of scale rather than a claim. The identical attacker function is then re-run against the same colours committed under a deliberately weakened 8-bit nonce, where it recovers every opening in 768 hashes — the only variable is the nonce space. Attack 2 is the extractor a verifier could run offline: given only the challenged edges and the opened colour pairs, it enumerates all 3^5 = 243 colourings and keeps every one no round rules out. Because the palette is re-permuted each round, the candidate set converges on the 18 proper colourings of this graph — which is exactly the statement being proved — and never on a single one, while folding in the broken commitments from Attack 1 collapses it to 6.

The lobby ends with a Python Challenge: you write a prover that has no secret and still gets past the lab's own Okamoto verifier from Exhibit 07, first by using two answers to one commitment, then by guessing one-bit challenges, and you measure how often it works.

There are no published known-answer vectors for the interactive Okamoto or GQ protocols. Their tests instead pin the exact RFC 3526 group-14 prime, independently establish that p and q = (p − 1)/2 are prime, recompute the deterministic h derivation, and verify every protocol and extraction equation with independent arithmetic.

## Exhibits

1. **Ali Baba Cave** — conceptual proof-of-knowledge intuition.
2. **Graph 3-Coloring ZKP** — real SHA-256 commitments plus two extractor attacks.
3. **Schnorr Identification Protocol** — real modular verification and nonce-leak recovery over readable parameters.
4. **Hash Commit-Reveal** — real Web Crypto SHA-256 binding and tamper detection.
5. **Fiat-Shamir (Non-Interactive)** — a hash-derived challenge with an explicit toy-domain collision.
6. **zk-SNARK Intuition** — a clearly labelled conceptual proving pipeline.
7. **Beyond Schnorr: representations and RSA roots** — real 2048-bit Okamoto and GQ proofs, two rewind extractors, exhaustive witness independence at toy size, and a deliberately broken e = 3 GQ challenge space.
8. **Sum-Check and GKR** — the sum-check protocol executed round by round over a selectable prime field (default p = 2^31 − 1) for an explicit low-degree polynomial on {0,1}^v, with every prover polynomial shown, the degree bound and recurrence enforced in every round, each challenge drawn only after its message, and a direct final evaluation; wrong-sum, inconsistent-round, excessive-degree, false-final-evaluation, malformed-transcript and tiny-field exhaustive controls; then the same checked primitive reused for one bounded GKR layer walk over a fixed two-layer add/mult circuit whose wiring, gate values and terminal multilinear-extension evaluation are recomputed independently.
9. **Challenge (on the lobby page)** — write a prover without the secret in Python, run it against the Okamoto verifier of Exhibit 07 in fresh games, and compare the measured success rate with your prediction.

## When to Use It

- Use it for onboarding engineers to zero-knowledge protocol flow because the exhibits show the full transcript lifecycle (commitment, challenge, response, verification) with inspectable values.
- Use it in interviews or classroom demos when you need concrete Schnorr and commit-reveal mechanics in a browser, since the implementation uses real BigInt modular arithmetic and Web Crypto SHA-256.
- Use it to teach *why* a protocol is zero-knowledge rather than to assert that it is, because the graph-coloring extractor bench runs two real attacks against the page's own digests and transcript and prints only what they returned.
- Use it for replayable protocol walkthroughs when deterministic scenarios matter, because the scenario preset and transcript lab pages let teams compare runs and reason about verifier outcomes.
- Use it to explain why Fiat-Shamir removes interactivity, because the dedicated exhibit derives the challenge from hashing transcript inputs and verifies the resulting non-interactive proof.
- Use it to compare Sigma protocols beyond Schnorr: Okamoto proves knowledge of a representation, GQ proves knowledge of an RSA root, and both reveal their witness under a same-commitment rewind.
- Use it to teach how a verifier checks a sum over 2^v points, or a circuit's evaluation, with one evaluation of its own, because the sum-check exhibit prints every round polynomial, every recurrence, every challenge and the soundness calculation from the run, and the GKR act reduces an output claim layer by layer down to the public inputs. The probability guarantees are labelled as requiring fresh, independent, uniformly sampled verifier challenges that remain unpredictable until the owning prover message is fixed; deterministic seeded mode is replayable but does not satisfy that assumption.
- Do NOT use it for production security decisions, because the project explicitly uses toy parameters and small-scale models (and two clearly-labelled conceptual exhibits, cave and snark intuition) rather than deployment-grade cryptographic hardening.

## Live Demo

**[systemslibrarian.github.io/crypto-lab-zk-proof-lab](https://systemslibrarian.github.io/crypto-lab-zk-proof-lab/)**

The demo lets users run eight exhibits, execute protocol rounds, simulate cheating behavior, and inspect verification outcomes and logs. It includes real `Run Protocol`, `Simulate Cheat`, `Submit Bids`, `Reveal Bids`, rewind, replay, and reset controls, plus explicit toy-vs-real parameter boundaries. The project does not provide encryption/decryption flows; it focuses on identification proofs, commitment verification, and transcript-based verification.

## What Can Go Wrong

- Reusing Schnorr nonces (`r`) can leak the secret (`x`) from two transcripts, which breaks the core secrecy guarantee of identification proofs.
- Using small or weak group parameters makes discrete-log attacks practical, so a verifier equation that passes in the toy demo would not imply real-world security.
- Omitting transcript/domain separation details in Fiat-Shamir challenge derivation can enable replay or malleability across contexts, undermining non-interactive soundness assumptions.
- The Fiat-Shamir exhibit deliberately reduces its SHA-256 digest to a challenge in `1..50`. With `?seed=3`, the original and altered messages have different full digests but the same challenge `26`, and verification passes. This is a toy challenge-domain collision, not a SHA-256 collision. All verdict text follows the actual equation and shows original/altered challenges; an unavailable hash produces no tamper verdict. Copy/Replay preserve the original proof. See [RFC 8235 §2.3](https://www.rfc-editor.org/rfc/rfc8235.html#section-2.3) for production-sized challenge and context requirements; this small-parameter exhibit is not an RFC-conforming implementation.
- Reusing or biasing commit-reveal nonces weakens hiding and can leak bid information before reveal, defeating fairness of the commit phase.
- Failing to enforce reveal windows in commit-reveal protocols allows strategic non-reveal (griefing), which is a protocol-level failure even when hash checks are correct.
- Reusing an Okamoto or GQ commitment across two different challenges exposes the representation or RSA root; the rewind panels compute that extraction rather than merely warning about it.
- Choosing a tiny GQ exponent also creates a tiny challenge space. The deliberately broken e = 3 mode shows a prover with only public y passing about one time in three; e = 65537 is the default.
- A sum-check verifier that drops the per-round degree bound can be beaten by a full-field interpolant of degree at most p − 1 that agrees with the honest message everywhere but one point. The exhibit prints its actual degree and shows it rejected on degree only when that degree exceeds the statement's public X1 bound; when the public bound already permits it, the page labels the example as not a degree-bound violation and reports its actual acceptance count. The mutation suite kills a verifier that stops enforcing a genuinely exceeded bound.
- A sum-check verifier's challenges must be drawn after the round's message is fixed. The exhibit's deterministic teaching seed exists so runs replay, and the page labels it as not cryptographically secure verifier randomness: a prover who knows the seed knows every challenge in advance.
- Static transcript replay rechecks structure and arithmetic but carries no timestamps, so it cannot prove that a recorded challenge was historically sampled after its message or was unpredictable. Those properties come from the live phase guard and fresh-random mode, respectively.
- Fields of 13, 7 or 5 elements make the soundness arithmetic readable, not meaningful. The census counts the constructed lie polynomial's actual roots rather than assuming every degree is attained, and the page caps probability bounds at 1 and marks raw union sums at least 1 as vacuous.
- The wrong-output and altered-line controls are probabilistic soundness examples, not guaranteed rejection scripts: a wrong output can survive at a root of its difference polynomial, and q(t) + t(t − 1) is unchanged when the verifier's line challenge is 0 or 1.

## Real-World Usage

- Bitcoin Taproot (BIP340): uses Schnorr signatures over secp256k1 for key-path spends and signature aggregation-friendly design.
- MuSig2 and related multisignature constructions: build threshold/co-signing workflows on Schnorr-style signing equations and nonce commitments.
- Zcash Sapling/Orchard proving systems: use Fiat-Shamir style transcripts to make zk proofs non-interactive in the random-oracle model.
- PLONK-family proving systems (including Halo2-style transcript designs): derive verifier challenges via Fiat-Shamir hashing of commitments and transcript state.
- Commit-reveal workflows in blockchain applications (sealed-bid auctions, name-registration schemes): use hash commitments first and delayed reveal to prevent premature disclosure and last-moment changes.

## Sources for Exhibit 08

- Lund, C., Fortnow, L., Karloff, H., Nisan, N. “Algebraic Methods for Interactive Proof Systems.” J. ACM 39(4):859–868, October 1992. doi:10.1145/146585.146605. Read in the author-hosted version (10 pages): §3 “The Protocol” (Theorem 1, Lemma 3, Lemma 4 — two distinct degree-≤r polynomials agree on at most r points, so a random a catches a wrong one with probability ≥ 1 − r/p — and the formal Expand/Shrink protocol with its N³/p bound) and §4 “Extensions” (Babai's O(N)-round Lagrange-basis shrink, and the note that Babai–Fortnow and Shamir arithmetize formulas and use “a protocol similar to that of Section 3” to count satisfying assignments). The paper states the technique for the permanent; the one-variable-per-round sum over {0,1}^v executed by the exhibit is that applied form.
- Goldwasser, S., Kalai, Y. T., Rothblum, G. N. “Delegating Computation: Interactive Proofs for Muggles.” STOC 2008, doi:10.1145/1374376.1374396; full version ECCC TR17-108, revision 1 (24 December 2017), 70 pages. Read: §2.5 “Interactive Sum-Check Protocol” (Figure 2, the protocol as executed in Act A, and Lemma 2.5 with soundness m·d/|F| and its proof); §3.1 (layered circuit of fan-in 2, add_i/mult_i as equations (4) and (5), the low-degree extensions Ṽ_i); §3.2 (the i'th phase — the sum-check over the wiring identity, the prover supplying Ṽ_i(ω₁), Ṽ_i(ω₂), and the line reduction steps 1–4 — and the final verification against the input's extension); §3.3 (soundness 7mdδ/|F|). GKR sum over H^m for an extension field H of GF(2) with low-degree extensions of degree δ and a β̃ factor; the exhibit takes H = {0,1} and the multilinear extensions, and reduces two claims to one on the line with ℓ(0) = b*, ℓ(1) = c* rather than GKR's fixed t₁, t₂. Both adaptations are stated on the page.
- Thaler, J. *Proofs, Arguments, and Zero-Knowledge*, manuscript dated 18 July 2023, consulted for notation and as the source of the worked example: §3.5 (Fact 3.5, Lemma 3.6 — the multilinear Lagrange basis, equations 3.1–3.2 — and Lemma 3.7), §4.1 (the sum-check description, Proposition 4.1 with error vd/|F|, and the worked example g = 2X₁³ + X₁X₃ + X₂X₃ with H = 12, s₁ = 8X₁³ + 2X₁ + 1, s₂ = 34 + X₂ at r₁ = 2, s₃ = 16 + 5X₃ at r₂ = 3, which the unit tests reproduce exactly), §4.6.4 (Lemma 4.7, equations 4.17–4.18, Remark 4.4 on the multilinear simplification, and Figure 4.13, the self-contained description Act B follows). This is a secondary source; the protocol is attributed to the two papers above.

The tests reproduce Thaler's published sum-check worked example. For the lab-specific bounded GKR circuit, they independently recompute the hypercube sum, every round polynomial, every multilinear extension and every wiring predicate; the tiny-field census compares the verifier's counts with a separately derived root-count formula.

## Challenge: pass the verifier without the secret

The Challenge panel stands at the end of the lobby page, before Further reading. You write
`def forge(oracle) -> list:` in Python, and the page runs it in fresh games. Every game makes a new
secret pair (α, β) and its statement u = g^α h^β mod p in RFC 3526 group 14, exactly as in
Exhibit 07. Your program never receives the pair.

- What the program receives: `oracle.info()` (free, up to 8 calls) returns p, q, g, h and u as
  decimal text and the number of rounds. `oracle.commit(str(u_t))` sends the commitment of the
  next round and returns the verifier's challenge, which is drawn after the commitment arrived.
  The program may commit once per round and no more.
- What it returns: a list with one response `[str(z_alpha), str(z_beta)]` per round, every number
  from 0 to q − 1.
- How a game is won: the program committed to every round, and the lab's own `okamotoVerify()`
  accepted every round. It checks the rounds in order and stops at the first refused one. A wrong
  type, a wrong number or a call over a limit ends the game as an error, never as a win.

| Exercise | What the program gets | Verifier | Predicted success |
| --- | --- | --- | --- |
| Two answers for one commitment (reused nonce) | two recorded sessions of the owner with the same commitment | 1 round, c from 0 to q − 1 | 100% for the worked program; about 1 in q for a guess |
| A one-bit challenge (guess and prepare) | the public values only | 3 rounds, c is 0 or 1 | (1/2)^3 = 12.5% for a prover that prepares every round; no prover without the secret does better |

In the first exercise the two answers z = nonce + c·secret differ only by (c1 − c2)·secret, so the
secret follows from one division mod q. RFC 8235, section 6, describes the same failure for Schnorr.
In the second exercise a prover picks its response first and solves the check for the commitment,
u_t = g^α_z h^β_z u^(−guess). It passes a round exactly when the challenge equals its guess. The
same program loses every game of the first exercise, whose challenge comes from 0 to q − 1.

The Schnorr exhibit is not used for the game: with p = 2053 and a generator of order 2052, any
program finds x by trying every exponent and then passes as an honest prover.

The take-home kit (`python/`, offered on the page as `zk-proof-lab-python-kit.zip`) plays the same
games with the Python standard library only: starters, worked solutions, a separate Python version
of the verifier and the rules in `oracle.py`, `run_game.py`, tests, and fixtures that were computed
outside this repository with Python's `pow()` and `hashlib` (p as OpenSSL prints its built-in
group `modp_2048`).

## How to Run Locally

```bash
git clone https://github.com/systemslibrarian/crypto-lab-zk-proof-lab
cd crypto-lab-zk-proof-lab
npm install
npm run dev
```

## Build & Verify

```bash
npm run typecheck                  # tsc over the crypto core, the Challenge and the unit tests
npm test                           # 20 Python kit tests, then 108 Vitest unit tests (10 for the Challenge)
npm run build                      # checks the reading list, then builds dist/
npm run test:a11y                  # 92 Playwright tests, 16 of them for the Challenge
npm run test:mutations             # the lab's 15 source mutations for Exhibits 07 and 08
npm run test:challenge-mutations   # 47 deliberate mistakes in the Challenge game, each caught by its named test
```

---

*Part of the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*

### Commitment property correction

The commit-reveal exhibit called a hash commitment "perfectly binding and computationally
hiding", which its own cheat verdict contradicted by reporting that finding a colliding
(bid, nonce) pair is *computationally infeasible*. A 256-bit digest cannot be injective on
longer inputs, so colliding pairs exist and binding rests on their being infeasible to
find: a hash commitment is computationally binding and computationally hiding. Pedersen is
not its reverse on both axes — only on hiding, which it makes perfect while its binding
stays computational. The exhibit and `js/commit.js` now say the same thing, and the primer
in `docs/zkp-primer.md` already did.

### GQ input verification correction

The prover now rejects inputs outside the canonical unit range before computing a
transcript. Rewinding preserves named membership errors and reports a nontrivial gcd
as a discovered factor, rather than hiding it behind a generic transcript rejection.
Retiring a result also disables its copy controls. The deploy gate replays all fifteen
source mutations — six for Exhibit 07 and nine for Exhibit 08 — with structured reports;
crashes, missing tests, and setup failures cannot count as kills.

## Further reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Original zero-knowledge paper.** S. Goldwasser, S. Micali, C. Rackoff. The Knowledge Complexity of Interactive Proof Systems. SIAM Journal on Computing 18(1), pp. 186–208, 1989. [doi:10.1137/0218012](https://doi.org/10.1137/0218012). Defines zero-knowledge proofs, proofs that convey no knowledge beyond the truth of the statement, and gives examples for quadratic residuosity and nonresiduosity, the first zero-knowledge proofs for languages not known to be efficiently recognizable; Exhibit 01 tells the idea as the Ali Baba cave story, and the extractor bench of Exhibit 02 measures what the lab's own transcripts and commitments reveal.
- **Schnorr proof construction.** F. Hao (editor). Schnorr Non-interactive Zero-Knowledge Proof. RFC 8235, 2017. [doi:10.17487/RFC8235](https://doi.org/10.17487/RFC8235). The published Schnorr non-interactive proof specification; an Informational RFC.
- **Weak Fiat-Shamir attacks.** Q. Dao, J. Miller, O. Wright, P. Grubbs. Weak Fiat-Shamir Attacks on Modern Proof Systems. 2023 IEEE Symposium on Security and Privacy (SP), pp. 199–216, 2023. [doi:10.1109/sp46215.2023.10179408](https://doi.org/10.1109/sp46215.2023.10179408). Finds 30 open-source implementations, across 12 modern proof systems, that apply Fiat-Shamir in its so-called weak form, and gives knowledge-soundness attacks on four of these systems; it notes that earlier work broke Schnorr's discrete-log proof the same way. Exhibit 05 makes that Schnorr proof non-interactive with a challenge hashed from R, the public key y and the message, and shows a different failure, a challenge cut down to 50 values.
- **Okamoto identification scheme.** T. Okamoto. Provably Secure and Practical Identification Schemes and Corresponding Signature Schemes. Advances in Cryptology — CRYPTO ’92, pp. 31–53, 1993. [doi:10.1007/3-540-48071-4_3](https://doi.org/10.1007/3-540-48071-4_3). Gives provably secure identification schemes and their corresponding signature schemes; Exhibit 07 and the Challenge card cite it for the Okamoto scheme that Exhibit 07 runs in the RFC 3526 group, a proof of knowledge of a representation u = g^α h^β, and the Challenge asks for a prover that passes this verifier without knowing α and β.
- **Finite-field group parameters.** T. Kivinen, M. Kojo. More Modular Exponential (MODP) Diffie-Hellman groups for Internet Key Exchange (IKE). RFC 3526, 2003. [doi:10.17487/RFC3526](https://doi.org/10.17487/RFC3526). The MODP group-parameter reference for the separate finite-field proof components.
- **Original sum-check technique.** C. Lund, L. Fortnow, H. Karloff, N. Nisan. Algebraic Methods for Interactive Proof Systems. Journal of the ACM 39(4), pp. 859–868, 1992. [doi:10.1145/146585.146605](https://doi.org/10.1145/146585.146605). Presents an algebraic technique for building interactive proofs and uses it to give every language in the polynomial-time hierarchy an interactive proof; the README's sources for Exhibit 08 attribute the sum-check protocol to this paper, and the exhibit runs that protocol round by round over a prime field against provers that lie about the sum, a round, the degree or the final evaluation.
- **SHA-2 component.** National Institute of Standards and Technology (US). Secure Hash Standard (SHS). FIPS 180-4, NIST, 2015. [doi:10.6028/NIST.FIPS.180-4](https://doi.org/10.6028/NIST.FIPS.180-4). The defining SHA-256 and SHA-512 function specification for the hash component.
- **Survey of proofs, arguments and zero-knowledge.** J. Thaler. Proofs, Arguments, and Zero-Knowledge. Foundations and Trends in Privacy and Security 4(2–4), pp. 117–660, 2022. [doi:10.1561/3300000030](https://doi.org/10.1561/3300000030). Surveys interactive proofs, arguments and zero-knowledge and treats the main approaches to efficient zero-knowledge arguments in one framework; the README's sources for Exhibit 08 name a 2023 manuscript version of this text as the source of the exhibit's notation and of the worked sum-check example that the unit tests reproduce.

<!-- END GENERATED FURTHER READING -->

The page and this list share `src/reading.json`. Run `npm run reading:write` in the application directory after editing it; the build runs `npm run reading:check`. [The verification record](docs/doi-verification.json) records bibliographic metadata and editions. Existing cryptographic code and dated research claims are unchanged.

## Related demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [ZK Arena](https://systemslibrarian.github.io/crypto-lab-zk-arena/)
- [Schnorr Forge](https://systemslibrarian.github.io/crypto-lab-schnorr-forge/)
- [Commit Gate](https://systemslibrarian.github.io/crypto-lab-commit-gate/)
- [SNARK Arena](https://systemslibrarian.github.io/crypto-lab-snark-arena/)
- [STARK Tower](https://systemslibrarian.github.io/crypto-lab-stark-tower/)
- [Bulletproofs](https://systemslibrarian.github.io/crypto-lab-bulletproofs/)

<!-- END GENERATED RELATED DEMOS -->
