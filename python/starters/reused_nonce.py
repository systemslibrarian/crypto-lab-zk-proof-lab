import secrets


def forge(oracle) -> list:
    # Big numbers travel as decimal text. int(text) reads them, str(number) writes them.
    info = oracle.info()
    p, q, g, h, u = (int(info[name]) for name in ("p", "q", "g", "h", "u"))

    # Two sessions of the real owner. Look at them: what do they have in common?
    first, second = info["recorded"]
    print("u_t of session 1 ends in", first["u_t"][-12:], "and the challenge ends in", first["c"][-12:])
    print("u_t of session 2 ends in", second["u_t"][-12:], "and the challenge ends in", second["c"][-12:])

    # Your round: send a commitment, receive the challenge c (as decimal text).
    a, b = secrets.randbelow(q), secrets.randbelow(q)
    u_t = pow(g, a, p) * pow(h, b, p) % p
    c = int(oracle.commit(str(u_t)))

    # The verifier checks g^z_alpha * h^z_beta == u_t * u^c (mod p).
    # TODO: find z_alpha and z_beta that pass this check. You do not know the secret pair (alpha, beta).
    z_alpha, z_beta = 0, 0

    # One response per round, in a list: [[z_alpha, z_beta]] as decimal text.
    return [[str(z_alpha), str(z_beta)]]
