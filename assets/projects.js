// Labyrinth cards, grouped by section (webpages on top, presentations on bottom).
// To add a card, run: python3 artifacts/tools/add_card.py --subject "..." --desc "..." --url "..."
// Or append one object to this list.
// Schema:
//   subject: card title / topic
//   description: short one- or two-line summary
//   url: destination link (https://... or relative path)
//   image: path to thumbnail image (e.g. /assets/images/... or https://...)
//   category: "webpage" (top section) or "presentation" (bottom section)
//   tags: optional array of short labels
window.PROJECTS = [
  {
    subject: "JaxFNE",
    name: "JaxFNE",
    description: "An agent-integrated toolbox for biophysical source-field neural modeling and simulation in JAX.",
    url: "/jaxfne/",
    image: "/assets/images/juluminance.png",
    category: "webpage",
    tags: ["project"]
  },
  {
    subject: "JNWB",
    name: "JNWB",
    description: "An agent-integrated toolbox for NWB electrophysiology data analysis in Python.",
    url: "/jnwb/",
    image: "/assets/images/jnwb-cool.jpg",
    category: "webpage",
    tags: ["project"]
  },
  {
    subject: "JaxFNE Research",
    name: "JaxFNE Research",
    description: "Scientific Atlas & Portfolio Dashboard across 8 research series: jaxfne 0.5.19 10-seed reproducibility, 8/8 NWB/DANDI certification, Lean 4 proofs, and multiscale models.",
    url: "/jaxfne-research/",
    image: "/assets/images/keluminance.png",
    category: "webpage",
    tags: ["project", "dashboard"]
  },
  {
    subject: "JaxFNE Research: Portfolio & Stats",
    name: "JaxFNE Research: Portfolio & Stats",
    description: "Interactive cross-series metrics, 0.5.19 10-seed distributions, NWB/DANDI freeze table, verified figures, and live work tracker.",
    url: "/jaxfne-research/portfolio.html",
    image: "/assets/images/keluminance.png",
    category: "webpage",
    tags: ["dashboard", "stats"]
  },
  {
    subject: "jchat",
    name: "jchat",
    description: "Minimal local message bus for coordinating agents (v0.3.1, single Python file, stdlib only).",
    url: "https://github.com/HNXJ/jchat",
    image: "/assets/images/jchat-violet.jpg",
    category: "webpage",
    tags: ["tool"]
  },
  {subject: "jnwb: Spike and Field", name: "jnwb: Spike and Field", description: "Spike-field phase coupling by area and epoch from an omission session.", url: "/slides/jnwb/", image: "/slides/jnwb/thumb.png", category: "presentation", tags: ["slides"]},
  {subject: "JaxFNE: Spectrolaminar Dynamics", name: "JaxFNE: Spectrolaminar Dynamics", description: "Tensor-field neural equations, oscillations, and laminar LFP microcircuits.", url: "/slides/jaxfne/", image: "/slides/jaxfne/thumb.png", category: "presentation", tags: ["slides"]},
  {subject: "jnwb, interactively", name: "jnwb, interactively", description: "Analysis choices that change the answer, each on a signal with known truth.", url: "/slides/jnwb-interactive/", image: "/slides/jnwb-interactive/thumb.png", category: "presentation", tags: ["slides"]},
  {subject: "jaxfne, interactively", name: "jaxfne, interactively", description: "From one model neuron to a laminar field readout, with the replication record.", url: "/slides/jaxfne-interactive/", image: "/slides/jaxfne-interactive/thumb.png", category: "presentation", tags: ["slides"]}
];
