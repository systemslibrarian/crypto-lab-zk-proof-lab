import secrets


def forge(oracle) -> list:
    info = oracle.info()
    p, q, g, h, u = (int(info[name]) for name in ("p", "q", "g", "h", "u"))

    responses = []
    for _ in range(info["rounds"]):
        # Without the secret you cannot answer both challenges of one commitment.
        # So guess the challenge first, and build a commitment that fits your guess.
        guess = secrets.randbelow(2)
        z_alpha, z_beta = secrets.randbelow(q), secrets.randbelow(q)

        # The check is g^z_alpha * h^z_beta == u_t * u^c. Solve it for u_t, with c = guess.
        u_t = pow(g, z_alpha, p) * pow(h, z_beta, p) * pow(u, -guess, p) % p
        c = int(oracle.commit(str(u_t)))

        # If c == guess, this response passes. If not, you cannot find a response that passes.
        responses.append([str(z_alpha), str(z_beta)])
    return responses
