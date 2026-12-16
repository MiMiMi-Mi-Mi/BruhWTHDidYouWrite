# BruhWTHDidYouWrite · 0.2.0 · Local model comparison

Historical results from the original QuilleX release. [Current installation guide](README.md#install-on-linux)

**Decision** — Keep Qwen3 4B as the default. Neither model produced more corrections than the other on these two samples. The larger model took longer and used more memory. This is a small regression check, not a general evaluation of either model.

## CPU measurements

| Model | English | German | Peak child RSS |
|---|---:|---:|---:|
| Qwen3 4B Instruct 2507 Q4_K_M | 20.37 s | 17.37 s | 4.66 GiB |
| Qwen2.5 7B Instruct Q4_K_M | 29.67 s | 26.61 s | 7.39 GiB |

Each cell is one invocation in a Linux test environment with llama.cpp b7950, CPU only, four inference threads, temperature zero, and the same ChatML instructions and constrained JSON schema as the 0.1.3 helper. No external spelling hints were provided for this comparison. Times include process startup and model loading. File caches and concurrent setup work can affect timing. Peak RSS includes mapped memory. These numbers do not estimate NVIDIA performance or the exact latency on your desktop.

The English test checked a transposition and sentence clarity. Both models found the typo and missed the broader clarity issue.

**German sample**

> Ich habe ein schöne Katze.

Both changed “ein” to “eine”. Explanation quality varied. The 4B response itself contained grammatical mistakes in its German explanation.

## End-to-end checks

The Firefox fixture also verified local fallback when the helper provided no suggestions.

The same word lists and logic can be tested locally with the Node test suite. The models are not bundled. The 4B model is installed by setup.py. The optional 7B comparison file was Qwen2.5-7B-Instruct-Q4_K_M.gguf with SHA-256 65b8fcd92af6b4fefa935c625d1ac27ea29dcb6ee14589c55a8f115ceaaa1423.
