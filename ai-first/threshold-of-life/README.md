# The Threshold of Life, version 0.3

Preliminary research note by Hassan Raza (AI FIRST). Not peer reviewed. Computer model only.

| File | What it is |
|---|---|
| `index.html`, `threshold-of-life-v0.3.pdf` | The note |
| `two_networks.c` | Main simulation (exact, using thinning) |
| `results.csv` | Every setting and count |
| `model.mjs`, `check.mjs` | The model written again in JavaScript, and a comparison with `results.csv` |

Reproduce:

    gcc -O3 -fopenmp two_networks.c -o two_networks -lm
    ./two_networks > results.csv
    node check.mjs

`results.csv` was made with seed 1, the default. A run takes a few minutes on two cores.
