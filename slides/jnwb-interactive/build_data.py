"""Regenerate data.js for the interactive jnwb slides. Every number the slides draw comes from here.

    python build_data.py /path/to/jnwb      # with that checkout installed (pip install -e)

Writes data.js beside this file. All signals are synthetic with known ground truth; controls are
asserted before anything is written.
"""
import itertools
import json
import subprocess
import sys
import tempfile
import warnings
from pathlib import Path

import numpy as np

import jnwb
import jnwb.testing as jt

REPO = Path(sys.argv[1]).resolve()
HERE = Path(__file__).resolve().parent
# The recorded SHA must be the code that ran.
assert Path(jnwb.__file__).resolve().is_relative_to(REPO), f"imported {jnwb.__file__}, not {REPO}"
assert not subprocess.check_output(["git", "-C", str(REPO), "status", "--porcelain", "jnwb"], text=True).strip()
FS = 1000.0


def rnd(a, n=3):
    a = np.round(np.asarray(a, dtype=float), n)
    return np.where(np.isfinite(a), a, None).tolist()


def num(v, n=3):
    return None if v is None or not np.isfinite(v) else round(float(v), n)


# ---- a file -----------------------------------------------------------------
def file_data():
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "tutorial.nwb"
        jt.build_canonical_tutorial_nwb(path)
        info = jnwb.inspect(path)
        spikes = jnwb.unit_spike_times(path, 0)
    lfp = info["processing_continuous"][0]
    return {
        "lfp": {"path": lfp["path"], "shape": lfp["data_shape"], "rate_hz": lfp["rate_hz"],
                "layout": lfp["layout"], "unit": lfp["unit"]},
        "electrodes": info["electrodes"]["n_rows"], "units": info["units"]["n_rows"],
        "intervals": [{"name": i["name"], "rows": i["n_rows"]} for i in info["interval_tables"]],
        "unit0_spikes": int(spikes.size),
    }


def refusal(label, call):
    try:
        out = call()
    except (ValueError, TypeError) as exc:
        return {"call": label, "raises": type(exc).__name__, "message": str(exc)}
    return {"call": label, "raises": None, "message": repr(float(out))}


def refusals_data():
    x = np.random.default_rng(0).normal(size=(2, 3000))
    return [
        refusal('aggregate_to_db([-1.0, 1.0], [1.0, 1.0], how="ratio_of_means")',
                lambda: jnwb.aggregate_to_db(np.array([-1.0, 1.0]), np.ones(2), how="ratio_of_means")),
        refusal("wpli(x, y[:100], fs=1000.0)", lambda: jnwb.wpli(x[0], x[1][:100], fs=FS)),
        refusal("fdr_correct([0.1, nan])", lambda: jnwb.fdr_correct(np.array([0.1, np.nan]))),
        refusal("pairwise_phase_consistency([0.3])   # one spike",
                lambda: jnwb.pairwise_phase_consistency(np.array([0.3]))),
    ]


# ---- smoothing latency ------------------------------------------------------
def crossing(t, y, level):
    i = int(np.argmax(y >= level))
    return float(np.interp(level, y[i - 1:i + 1], t[i - 1:i + 1]))


def smoothing_data():
    bin_ms, lo, hi = 1.0, 5.0, 40.0
    t = np.arange(-200, 300) + 0.5
    truth = np.where(t < 0, lo, hi)
    counts = np.random.default_rng(1).poisson(truth * bin_ms / 1000.0, size=(40, t.size))
    psth = counts.mean(0) / (bin_ms / 1000.0)
    half = (lo + hi) / 2
    widths = {}
    for w in (5, 10, 20, 30, 50):
        row = {}
        for name, f in (("causal", lambda r: jnwb.causal_exp_smooth(r, bin_ms, tau_ms=w)),
                        ("gauss", lambda r: jnwb.gaussian_smooth_rate(r, bin_ms, sigma_ms=w))):
            step = f(truth)
            # A causal value is known at its bin's right edge; the symmetric kernel sits on the bin centre.
            tc = t + bin_ms / 2 if name == "causal" else t
            onset, half_ms = crossing(tc, step, lo + 0.05 * (hi - lo)), crossing(tc, step, half)
            if name == "causal":
                assert onset > 0 and abs(half_ms - w * np.log(2)) < 0.6
            row[name] = {"step": rnd(step, 2), "noisy": rnd(f(psth), 2),
                         "half_ms": num(half_ms, 1), "onset_ms": num(onset, 1)}
        widths[str(w)] = row
    return {"t": rnd(t, 1), "truth": rnd(truth, 1), "widths": widths, "trials": 40}


# ---- logarithm last ---------------------------------------------------------
def decibel_data():
    ratio, n_units = 2.0, 20000
    ks = [2, 4, 8, 16, 64]
    edges = np.linspace(-15, 21, 73)
    cells = {}
    for k_sig in ks:
        for k_base in ks:
            rng = np.random.default_rng(100 * k_sig + k_base)
            sig = ratio * rng.gamma(k_sig, 1 / k_sig, n_units)
            base = rng.gamma(k_base, 1 / k_base, n_units)
            per_unit = 10 * np.log10(sig / base)
            cells[f"{k_sig}|{k_base}"] = {
                "mean_db": num(per_unit.mean()),
                "mean_of_ratios": num(jnwb.aggregate_to_db(sig, base, how="mean_of_ratios", aggregate_over=0)),
                "ratio_of_means": num(jnwb.aggregate_to_db(sig, base, how="ratio_of_means", aggregate_over=0)),
                "hist": np.histogram(np.clip(per_unit, -15, 20.99), edges)[0].tolist(),
            }
    truth = 10 * np.log10(ratio)
    assert all(abs(c["ratio_of_means"] - truth) < 0.1 for c in cells.values())
    return {"truth_db": num(truth), "trials": ks, "n_units": n_units, "edges": rnd(edges, 2), "cells": cells}


# ---- zero-lag mixing --------------------------------------------------------
def mixing_data():
    n, seeds, nperseg = int(60 * FS), 20, 1000  # 1 Hz bins, the same for both estimators
    draws = []
    for seed in range(seeds):
        rng = np.random.default_rng(seed)
        spec = np.fft.rfft(rng.normal(size=n))
        f = np.fft.rfftfreq(n, 1 / FS)
        common = np.fft.irfft(np.where((f >= 8) & (f <= 12), spec, 0), n)
        draws.append((common / common.std(), *rng.normal(size=(2, n))))
    mix = [0.0, 0.25, 0.5, 1.0, 1.5, 2.0]
    out = {}
    for lag_ms in (0, 10, 25):
        rows = []
        for m in mix:
            vals = []
            for common, a, b in draws:
                x = a + m * common
                y = b + m * np.roll(common, int(lag_ms))
                coh = jnwb.cross_area_coherence(x, y, fs=FS, freq_bands_hz={"alpha": (8.0, 12.0)}, n_surrogates=1,
                                                nperseg=nperseg)
                w = jnwb.wpli(x, y, fs=FS, freq_range_hz=(8.0, 12.0), nperseg=nperseg)
                vals.append((coh["band_coherence"]["alpha"], w["wpli"], w["wpli_debiased_sq"]))
            rows.append(dict(zip(("coherence", "wpli", "wpli_deb"), (num(v) for v in np.mean(vals, 0)))))
        out[str(lag_ms)] = rows
    # Controls: shared signal at zero lag raises coherence only; a lag raises both.
    assert out["0"][-1]["coherence"] > 0.5 and out["0"][-1]["wpli"] < 0.3
    assert out["25"][-1]["wpli"] > 0.8
    assert max(abs(r["wpli_deb"]) for r in out["0"]) < 0.02
    common, a, b = draws[0]
    example = {"x": rnd((a + 1.5 * common)[:600], 2), "y": rnd((b + 1.5 * common)[:600], 2)}
    return {"mix": mix, "lags": out, "example": example, "seconds": 60, "seeds": seeds}


# ---- spike-field consistency ------------------------------------------------
def ppc_data():
    ns = [5, 10, 20, 50, 100, 300, 1000]
    out = {}
    for name, kappa in (("unlocked", 0.0), ("locked", 0.8)):
        rng = np.random.default_rng(3 + int(kappa * 10))
        big = rng.vonmises(0.0, kappa, 400000) if kappa else rng.uniform(-np.pi, np.pi, 400000)
        truth = float(np.abs(np.exp(1j * big).mean()) ** 2)
        rows = []
        for n in ns:
            ph = rng.vonmises(0.0, kappa, (2000, n)) if kappa else rng.uniform(-np.pi, np.pi, (2000, n))
            r2 = np.abs(np.exp(1j * ph).mean(1)) ** 2
            ppc = jnwb.pairwise_phase_consistency(ph, axis=-1)
            rows.append({"n": n, "r2": [num(r2.mean(), 4), num(np.quantile(r2, .05), 4), num(np.quantile(r2, .95), 4)],
                         "ppc": [num(ppc.mean(), 4), num(np.quantile(ppc, .05), 4), num(np.quantile(ppc, .95), 4)]})
        assert abs(rows[1]["ppc"][0] - truth) < 0.02
        out[name] = {"truth": num(truth, 4), "rows": rows}
    return {"reps": 2000, "cases": out}


# ---- sign-flip --------------------------------------------------------------
def signflip_data():
    ns, effects = [5, 6, 8, 10, 12, 16], [0.0, 0.5, 1.0, 1.5]
    base = np.random.default_rng(4).normal(size=16)
    cells = {}
    for n in ns:
        for d in effects:
            diffs = base[:n] + d
            obs, p, floor = jnwb.exact_sign_flip(diffs)
            signs = np.array(list(itertools.product((-1.0, 1.0), repeat=n)))
            null = signs @ diffs / n
            # The histogram shown must be the distribution jnwb's p comes from.
            assert np.isclose(np.mean(np.abs(null) >= abs(obs) - 1e-12), p)
            lim = float(np.abs(null).max()) * 1.001
            counts, edges = np.histogram(null, bins=41, range=(-lim, lim))
            cells[f"{n}|{d}"] = {"obs": num(obs), "p": float(f"{p:.6g}"), "floor": float(f"{floor:.6g}"),
                                 "edges": rnd(edges, 4), "counts": counts.tolist(), "diffs": rnd(diffs, 2)}
    return {"ns": ns, "effects": effects, "cells": cells}


# ---- false discovery rate ---------------------------------------------------
def fdr_data():
    from math import erfc, sqrt
    m, z, alpha = 40, 3.0, 0.05
    pval = np.vectorize(lambda s: erfc(abs(s) / sqrt(2)))
    cells = {}
    for k in (0, 5, 10, 20):
        rng = np.random.default_rng(5)
        real = np.arange(m) < k
        p = pval(rng.normal(size=m) + z * real)
        q = jnwb.fdr_correct(p)
        order = np.argsort(p)
        sims = np.random.default_rng(6)
        tally = {"raw": [], "bh": []}
        for _ in range(2000):
            ps = pval(sims.normal(size=m) + z * real)
            for name, hit in (("raw", ps < alpha), ("bh", jnwb.fdr_correct(ps) < alpha)):
                false = int((hit & ~real).sum())
                tally[name].append((false > 0, false / max(1, hit.sum()), int((hit & real).sum()) / max(1, k)))
        avg = {name: {"any_false": num(np.mean([r[0] for r in v])), "fdp": num(np.mean([r[1] for r in v])),
                      "power": num(np.mean([r[2] for r in v])) if k else None} for name, v in tally.items()}
        cells[str(k)] = {"p": rnd(p[order], 10), "q": rnd(q[order], 10), "real": real[order].astype(int).tolist(),
                         "average": avg}
    return {"m": m, "z": z, "alpha": alpha, "reps": 2000, "cells": cells}


# ---- laminar crossover ------------------------------------------------------
def laminar_data():
    snrs, seeds = [0.3, 1.0, 3.0, 5.0, 7.0, 10.0, 30.0], 40
    cells = {}
    for snr in snrs:
        errs, accepted, shown, ratio = [], 0, None, []
        for seed in range(seeds):
            motif = jt.synth_laminar_motif(24, 5000, FS, c_crossover=11.5, pitch_um=100.0, snr=snr, rng=seed)
            # snr is a gain on the motif, not a ratio; the same seed at gain 0 gives the background alone.
            background = jt.synth_laminar_motif(24, 5000, FS, c_crossover=11.5, pitch_um=100.0, snr=0.0, rng=seed).lfp
            ratio.append(np.median((motif.lfp - background).std(-1) / background.std(-1)))
            freqs, psd = jnwb.compute_psd(motif.lfp, FS, axis=-1)
            res = jnwb.vflip(psd, freqs, contact_spacing_um=100.0)
            if res.accepted:
                accepted += 1
                errs.append(abs(res.crossover_contact - motif.crossover_contact))
            if seed == 0:
                keep = (freqs >= 4) & (freqs <= 150)
                rel = psd[:, keep] / psd[:, keep].max(0, keepdims=True)
                band = lambda lo, hi: rnd(rel[:, (freqs[keep] >= lo) & (freqs[keep] <= hi)].mean(1), 3)
                shown = {"rel": rnd(rel, 3), "freqs": rnd(freqs[keep], 1), "accepted": bool(res.accepted),
                         "low": band(8, 30), "high": band(50, 150),
                         "score": num(res.support_score, 2), "reason": res.rejection_reason,
                         "crossover": num(res.crossover_contact, 2) if res.accepted else None}
        cells[str(snr)] = {**shown, "sd_ratio": num(np.median(ratio), 2), "accept_rate": num(accepted / seeds), "median_error": num(np.median(errs), 2) if errs else None}
    noise = 0
    for seed in range(seeds):
        x = np.random.default_rng(seed).normal(size=(24, 5000))
        freqs, psd = jnwb.compute_psd(x, FS, axis=-1)
        noise += bool(jnwb.vflip(psd, freqs, contact_spacing_um=100.0).accepted)
    return {"snrs": snrs, "seeds": seeds, "truth": 11.5, "noise_accept_rate": num(noise / seeds), "cells": cells}


# ---- time-frequency ---------------------------------------------------------
def tfr_data():
    t = np.arange(0, 2.0, 1 / FS)
    sig = np.zeros_like(t)
    events = [(10.0, 0.40, 0.90), (40.0, 1.20, 1.28), (40.0, 1.36, 1.44)]
    for f0, a, b in events:
        on = (t >= a) & (t < b)
        sig[on] += np.sin(2 * np.pi * f0 * (t[on] - a)) * np.hanning(on.sum())
    sig += 0.05 * np.random.default_rng(7).normal(size=t.size)
    freqs = np.geomspace(5, 80, 36)
    out = {}
    for n in (2, 3, 5, 8, 12):
        r = jnwb.complex_tfr(sig, FS, freqs_hz=freqs, n_cycles=float(n))
        amp = np.asarray(r.amplitude)[:, ::8]
        coi = np.asarray(r.coi_mask)[:, ::8]
        out[str(n)] = {"amp": rnd(amp, 3), "valid": (coi.astype(int)).tolist(),
                       "sigma_t_ms_10hz": num(n / (2 * np.pi * 10) * 1000, 1),
                       "sigma_f_hz_10hz": num(10 / n, 2)}
    return {"t_ms": rnd(t[::8] * 1000, 1), "signal": rnd(sig[::4], 3), "signal_dt_ms": 4.0,
            "freqs": rnd(freqs, 1), "events": events, "cycles": out}


with warnings.catch_warnings():
    warnings.simplefilter("error", RuntimeWarning)
    data = {"meta": {"jnwb": jnwb.__version__,
                     "sha": subprocess.check_output(["git", "-C", str(REPO), "rev-parse", "HEAD"], text=True).strip()},
            "file": file_data(), "refusals": refusals_data(), "smoothing": smoothing_data(),
            "decibel": decibel_data(), "mixing": mixing_data(), "ppc": ppc_data(),
            "signflip": signflip_data(), "fdr": fdr_data(), "laminar": laminar_data(), "tfr": tfr_data()}
out = HERE / "data.js"
out.write_text("window.DATA=" + json.dumps(data, separators=(",", ":"), allow_nan=False) + ";\n",
               encoding="utf-8", newline="\n")
print(f"{out} {out.stat().st_size / 1e6:.2f} MB  jnwb {jnwb.__version__} @ {data['meta']['sha'][:10]}")
