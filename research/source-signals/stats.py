"""Statistics for PREREG.md: always-valid confidence sequences (predictable plug-in empirical-Bernstein, Waudby-Smith and
Ramdas 2023), anytime-valid p-values, Benjamini-Hochberg, empirical-Bayes shrinkage."""
import math
import numpy as np

def _psi(l): return (-math.log(1 - l) - l) / 4

def cs_bounds(x01, alpha=.05, c=.5):
    """Running-intersection confidence sequence for the mean of [0, 1] data, in arrival order. Returns (lo, hi) at the end."""
    lo, hi = 0.0, 1.0
    s_lx = s_l = s_vpsi = 0.0; mu_hat, sig2 = .5, .25; sum_x = sum_sq = 0.0
    for t, x in enumerate(x01, 1):
        lam = min(math.sqrt(2 * math.log(2 / alpha) / (sig2 * t * math.log(1 + t))), c)
        s_lx += lam * x; s_l += lam; s_vpsi += 4 * (x - mu_hat) ** 2 * _psi(lam)
        center = s_lx / s_l; rad = (math.log(2 / alpha) + s_vpsi) / s_l
        lo, hi = max(lo, center - rad), min(hi, center + rad)
        sum_x += x; mu_hat = (.5 + sum_x) / (t + 1)
        sum_sq += (x - mu_hat) ** 2; sig2 = (.25 + sum_sq) / (t + 1)
    return lo, hi

def clv_cs(clv, alpha=.05, t_star=500, burn_in=50):
    """Asymptotic confidence sequence for mean CLV (Waudby-Smith, Arnold, Wu, Howard, Ramdas 2021, Robbins-normal mixture
    with the running variance), running intersection over arrival order. PREREG.md amendment 1."""
    if not len(clv): return None
    alpha = min(alpha, .999)
    rho2 = (-2 * math.log(alpha) + math.log(-2 * math.log(alpha) + 1)) / t_star
    lo, hi, s, ss = -1.0, 1.0, 0.0, 0.0
    for t, v in enumerate(clv, 1):
        s += v; ss += v * v; m = s / t; sd = math.sqrt(max(ss / t - m * m, 1e-10))
        if t < burn_in: continue
        rad = sd * math.sqrt(2 * (t * rho2 + 1) / (t * t * rho2) * math.log(math.sqrt(t * rho2 + 1) / alpha))
        lo, hi = max(lo, m - rad), min(hi, m + rad)
    return [round(lo, 4), round(hi, 4)]

def anytime_p(clv):
    """Smallest alpha at which the sequence excludes 0 (two-sided)."""
    if len(clv) < 2: return 1.0
    a, b = 1e-6, 1.0
    if not _excl(clv, b): return 1.0
    for _ in range(40):
        m = math.sqrt(a * b)
        if _excl(clv, m): b = m
        else: a = m
    return b
def _excl(clv, alpha):
    lo, hi = clv_cs(clv, alpha); return lo > 0 or hi < 0

def bh(pvals, q=.10):
    """Benjamini-Hochberg: returns a list of booleans (discovery) in input order."""
    order = sorted(range(len(pvals)), key=lambda i: pvals[i]); m = len(pvals); k = 0
    for r, i in enumerate(order, 1):
        if pvals[i] <= q * r / m: k = r
    out = [False] * m
    for r, i in enumerate(order, 1): out[i] = r <= k
    return out

def eb_shrink(cells):
    """cells: {name: (mean, se, n)}. Normal-normal shrinkage toward the precision-weighted grand mean, method of moments."""
    ok = {k: v for k, v in cells.items() if v[2] >= 2 and v[1] > 0}
    if len(ok) < 2: return {k: v[0] for k, v in cells.items()}
    m = np.array([v[0] for v in ok.values()]); s2 = np.array([v[1] ** 2 for v in ok.values()])
    grand = float(np.average(m, weights=1 / s2)); tau2 = max(0.0, float(np.var(m, ddof=1) - np.mean(s2)))
    return {k: (grand + (tau2 / (tau2 + v[1] ** 2)) * (v[0] - grand) if k in ok else grand) for k, v in cells.items()}

def posts_needed(sd, target=.01, alpha=.05):
    """Posts for the sequence's half-width to reach the target at this spread of CLV (simulated with constant data)."""
    if not sd or sd <= 0: return None
    rng = np.random.default_rng(1)
    for n in (25, 50, 100, 200, 400, 800, 1600, 3200, 6400, 12800):
        x = np.clip(rng.normal(0, sd, n), -1, 1); lo, hi = clv_cs(list(x), alpha)
        if (hi - lo) / 2 <= target: return n
    return 12800
