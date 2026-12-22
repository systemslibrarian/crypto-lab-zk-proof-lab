import secrets


def forge(oracle) -> list:
    # Big numbers travel as decimal text. int(text) reads them, str(number) writes them.
    info = oracle.info()
    p, q, g, h, u = (int(info[name]) for name in ("p", "q", "g", "h", "u"))
    print("rounds in this session:", info["rounds"])

    responses = []
    for _ in range(info["rounds"]):
        # Send a commitment. The verifier answers with the challenge c: the number 0 or 1.
        a, b = secrets.randbelow(q), secrets.randbelow(q)
        u_t = pow(g, a, p) * pow(h, b, p) % p
        c = int(oracle.commit(str(u_t)))

        # The verifier checks g^z_alpha * h^z_beta == u_t * u^c (mod p).
        # TODO: pass this check in every round without the secret pair (alpha, beta).
        # You may change u_t above, but you must send it before you see c.
        z_alpha, z_beta = secrets.randbelow(q), secrets.randbelow(q)
        responses.append([str(z_alpha), str(z_beta)])

    # A list with one response per round: [[z_alpha, z_beta], ...] as decimal text.
    return responses
