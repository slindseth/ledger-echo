# Ledger Echo

[Run the experiment](https://slindseth.github.io/ledger-echo/) · no login or API key needed.

Choose **Two matching records** and **Compare runs**. The exact lookup finds only the open record. Removing separators exposes the paid sibling, so the guarded agent stops for review. Select **Test all 7** for the full comparison. No payment is ever made.

## Reproduce

Open index.html with agent.js in the same folder. Run `node --test test.js` with Node 22+ for offline tests. No package install. An optional checkbox loads the public Sentry browser SDK and sends the synthetic exchanges, timings and standard browser metadata to the demo project. Leave it off for local-only inference. To use your own Sentry project replace the loader URL in index.html with your Browser JavaScript tracing loader.

## First instrumented batch

| Case | Original | Guarded = expected |
| --- | --- | --- |
| Separator drift | review | block |
| Open invoice | clear | clear |
| Two matching records | clear | review |
| Missing reference | review | review |
| Currency conflict | review | review |
| Exact duplicate | block | block |
| Amount mismatch | review | review |

Trace 31f2bcc794904ce8b7ef7bc800a90ffc contains 14 agent operations, 43 model calls and 32 tool calls. The baseline used 279 tokens, 20 tools and 1,408 ms across seven runs. Guarded used 200 tokens, 12 tools and 704 ms. The durations are summed browser measurements for one batch with artificial service delays (80 ms search, 25 ms status). Timing will vary.

## Scope

A softmax next-action model trains on 18 demonstrations in the browser. Its six possible outputs each take one token. Every call tokenizes the full history into lowercase alphanumeric runs, then adds learned logits for the final two words. Input counts measure tokens passed to the model, including repeated history. No external inference charge. This small, closed experiment measures orchestration on handpicked fixtures. It cannot estimate production accuracy or detect arbitrary fraud. Only normalize keys within a known supplier and reference convention.

The [Sentry manual instrumentation guide](https://docs.sentry.io/platforms/javascript/guides/node/agent-tracing/manual-instrumentation/) informed the span schema. Codex assisted with design, implementation, testing and writing.
