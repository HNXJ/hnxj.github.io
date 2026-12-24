"""Regenerate data.js for the interactive jaxfne slides. Every number the slides draw comes from here.

    python build_data.py /path/to/jaxfne      # with that checkout installed (pip install -e)

Writes data.js beside this file. Controls are asserted before anything is written.
"""
import dataclasses
import json
import subprocess
import sys
from pathlib import Path

import jax
import numpy as np

import jaxfne as jtfne

REPO = Path(sys.argv[1]).resolve()
HERE = Path(__file__).resolve().parent
CLASSES = ["E", "PV", "SST", "VIP"]


def rnd(a, n=3):
    return np.round(np.asarray(a, dtype=float), n).tolist()


# ---- one emitter ------------------------------------------------------------
def single(cls, drive, dt_ms, duration_ms):
    p = jtfne.izhikevich_params_from_labels((cls,))
    p = dataclasses.replace(p, drive=p.drive * 0 + float(drive), W=p.W * 0)
    v, spk, _ = jtfne.simulate_eig_izhikevich(p, int(round(duration_ms / dt_ms)), dt_ms,
                                              jax.random.PRNGKey(0), noise_scale=0.0)
    return np.asarray(v)[:, 0], np.asarray(spk)[:, 0]


def emitter_data():
    params, traces, fi = {}, {}, {}
    drives = list(range(0, 21))
    fine = [x / 2 for x in range(0, 61)]
    for c in CLASSES:
        p = jtfne.izhikevich_params_from_labels((c,))
        params[c] = {k: round(float(np.asarray(getattr(p, k))[0]), 4) for k in ("a", "b", "c", "d", "drive")}
        traces[c] = []
        for d in drives:
            v, spk = single(c, d, 0.25, 400.0)
            traces[c].append({"v": np.round(v.reshape(-1, 2).max(1)).astype(int).tolist(),
                              "n": int(spk.sum())})
        fi[c] = [round(float(single(c, d, 0.25, 2000.0)[1][2000:].sum()) / 1.5, 2) for d in fine]
    dts = []
    for dt in (0.0625, 0.125, 0.25, 0.5, 1.0):
        v, spk = single("E", 10.0, dt, 300.0)
        dts.append({"dt": dt, "spikes": rnd(np.flatnonzero(spk) * dt, 3)})
    return {"params": params, "drives": drives, "trace_dt_ms": 0.5, "traces": traces,
            "fi_drives": fine, "fi_hz": fi, "dt_study": {"drive": 10, "runs": dts}}


# ---- canonical column -------------------------------------------------------
def column_data():
    tensor = jtfne.load_canonical_neuronal_tensor("canonical-v1-column-1000n")
    model = jtfne.construct(tensor, jtfne.RuntimeConfiguration(seed=0, duration_ms=1000.0, dt_ms=0.5))
    emitter, edges = model.params["emitter"], model.params["edge_list"]
    base = jtfne.simulate(model)

    def run(drive_gain=1.0, rec_gain=1.0):
        p = dict(model.params)
        p["emitter"] = dataclasses.replace(emitter, drive=emitter.drive * drive_gain)
        p["edge_list"] = dataclasses.replace(edges, weight_magnitude=edges.weight_magnitude * rec_gain)
        return jtfne.simulate(dataclasses.replace(model, params=p))

    # Positive control: unit gains reproduce the unmodified run bit for bit.
    assert np.array_equal(np.asarray(run().spikes), np.asarray(base.spikes))
    assert not np.array_equal(np.asarray(run(rec_gain=0.0).spikes), np.asarray(base.spikes))
    assert not np.array_equal(np.asarray(run(drive_gain=0.0).spikes), np.asarray(base.spikes))
    # Without drive or recurrence the model's noise alone sustains no firing.
    assert not np.asarray(run(0.0, 0.0).spikes)[200:].any()

    labels = np.asarray(emitter.labels)
    layers = np.asarray(emitter.layer_labels)
    pos = np.asarray(model.params["positions"])  # mm
    order = np.lexsort((pos[:, 2], [CLASSES.index(c) for c in labels]))
    shown = order[::4]

    drive_gains, rec_gains = [0.0, 0.5, 0.75, 1.0, 1.25, 1.5], [0.0, 1.0, 5.0, 10.0, 20.0]
    runs = {}
    for dg in drive_gains:
        for rg in rec_gains:
            spk = np.asarray(run(dg, rg).spikes) > 0
            t, n = np.nonzero(spk[:, shown])
            runs[f"{dg}|{rg}"] = {
                "t": (t * 0.5).astype(float).tolist(), "n": n.tolist(),
                "total_spikes": int(spk.sum()),
                # After 100 ms, past the burst set off by the random initial voltages.
                "rate": {c: round(float(spk[200:, labels == c].mean() / 0.0005), 2) for c in CLASSES},
                "pop": rnd(spk.reshape(200, 10, -1).mean((1, 2)) / 0.0005, 2),
            }

    f = base.field
    phi, csd = np.asarray(f.phi_e_proxy), np.asarray(f.csd_proxy)
    depth = np.asarray(f.contact_depths)
    kernel = np.asarray(f.kernel)
    assert np.allclose(np.asarray(base.sources) @ kernel.T, phi, rtol=1e-4)
    assert np.allclose(csd, np.asarray(jtfne.csd_tensor(f.phi_e_proxy, depth[1] - depth[0])), rtol=1e-5)
    down = lambda a: a.reshape(500, 4, -1).mean(1).T  # contacts x 2 ms bins
    height_um = float(model.params["column_height_mm"]) * 1000.0
    return {
        "n": int(labels.size), "height_um": height_um, "n_edges": int(np.asarray(edges.pre).size),
        "neurons": {"x_um": rnd(pos[:, 0] * 1000, 1), "z_um": rnd(pos[:, 2] * 1000, 1),
                    "cls": [CLASSES.index(c) for c in labels], "layer": layers.tolist()},
        "shown_cls": [CLASSES.index(c) for c in labels[shown]],
        "drive_gains": drive_gains, "rec_gains": rec_gains, "runs": runs,
        "field": {"depth_um": rnd(depth * height_um, 0), "bin_ms": 2.0,
                  "phi": rnd(down(phi), 1), "csd": rnd(down(csd), 0),
                  "kernel": rnd(kernel, 4),
                  "lfp_equals_phi": bool(np.array_equal(f.lfp_proxy, f.phi_e_proxy)),
                  "source_equals_phi": bool(np.array_equal(f.source_proxy, f.phi_e_proxy))},
    }


# ---- replication ledger (copied, not re-scored) -----------------------------
def ledger_data():
    d = json.loads((REPO / "dashboard" / "data" / "replications.json").read_text(encoding="utf-8"))
    return {"generated": d["generated"], "papers": [
        {"id": p["id"], "title": p["title"], "class": p["class"],
         "criteria": [{"id": c["id"], "verdict": c["verdict"], "claim": c.get("claim", "")}
                      for c in p.get("criteria") or []]}
        for p in d["papers"]]}


# The recorded SHA must be the code that ran.
assert Path(jtfne.__file__).resolve().is_relative_to(REPO), f"imported {jtfne.__file__}, not {REPO}"
assert not subprocess.check_output(["git", "-C", str(REPO), "status", "--porcelain", "jaxfne"], text=True).strip()
sha = subprocess.check_output(["git", "-C", str(REPO), "rev-parse", "HEAD"], text=True).strip()
data = {"meta": {"jaxfne": jtfne.__version__, "sha": sha, "seed": 0},
        "emitter": emitter_data(), "column": column_data(), "ledger": ledger_data()}
out = HERE / "data.js"
out.write_text("window.DATA=" + json.dumps(data, separators=(",", ":"), allow_nan=False) + ";\n",
               encoding="utf-8", newline="\n")
print(f"{out} {out.stat().st_size / 1e6:.2f} MB  jaxfne {jtfne.__version__} @ {sha[:10]}")
