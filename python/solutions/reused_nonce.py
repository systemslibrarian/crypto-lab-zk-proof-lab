import secrets


def forge(oracle) -> list:
    info = oracle.info()
    p, q, g, h, u = (int(info[name]) for name in ("p", "q", "g", "h", "u"))

    # Both recorded sessions start with the same commitment u_t: the owner used one nonce twice.
    first, second = info["recorded"]
    c1, c2 = int(first["c"]), int(second["c"])

    # Every answer is z = nonce + c * secret (mod q). Subtract the second answer from the first:
    # the nonce cancels, and (c1 - c2) * secret is left.
    dz_alpha = int(first["z_alpha"]) - int(second["z_alpha"])
    dz_beta = int(first["z_beta"]) - int(second["z_beta"])
    dc = c1 - c2

    # Divide by dc. q is prime and c1 != c2, so the inverse exists.
    inverse = pow(dc, -1, q)
    alpha, beta = dz_alpha * inverse % q, dz_beta * inverse % q

    # Now answer like the owner: a fresh nonce, then z = nonce + c * secret.
    a, b = secrets.randbelow(q), secrets.randbelow(q)
    c = int(oracle.commit(str(pow(g, a, p) * pow(h, b, p) % p)))
    return [[str((a + c * alpha) % q), str((b + c * beta) % q)]]
