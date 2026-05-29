### Large-Scale Execution (50,000 Tests)
Goal: Verify if performance benefits compound or platoe at scale.

```bash
hyperfine --warmup 2 "node --test --test-concurrency=1 bench/stress.bdd.js" "node --test --test-concurrency=1 bench/stress.tape.js" "node bin/yieldx.js bench/stress.yield.js"
```
```text
Benchmark 1: node --test --test-concurrency=1 bench/stress.bdd.js
  Time (mean ± σ):      4.236 s ±  0.183 s    [User: 5.593 s, System: 0.749 s]
  Range (min … max):    3.949 s …  4.507 s    10 runs

Benchmark 2: node --test --test-concurrency=1 bench/stress.tape.js
  Time (mean ± σ):      3.762 s ±  0.040 s    [User: 5.081 s, System: 0.617 s]
  Range (min … max):    3.704 s …  3.832 s    10 runs

Benchmark 3: node bin/yieldx.js bench/stress.yield.js
  Time (mean ± σ):     105.4 ms ±   1.0 ms    [User: 118.5 ms, System: 19.0 ms]
  Range (min … max):   104.1 ms … 108.2 ms    27 runs

Summary
  node bin/yieldx.js bench/stress.yield.js ran
   35.68 ± 0.51 times faster than node --test --test-concurrency=1 bench/stress.tape.js
   40.18 ± 1.77 times faster than node --test --test-concurrency=1 bench/stress.bdd.js
```

## The "AST Thrashing" Unit Test
Goal: Generate 10,000 synchronous assertions. node:test will allocate 10,000 objects in memory and traverse an AST before running. yieldx will unroll and garbage collect them instantly, utilizing 
O(1) memory.

```bash
hyperfine --warmup 2 "node --test --test-concurrency=1 bench/unit.bdd.js" "node --test --test-concurrency=1 bench/unit.tape.js" "node bin/yieldx.js bench/unit.yield.js"
```
```text
Benchmark 1: node --test --test-concurrency=1 bench/unit.bdd.js
  Time (mean ± σ):     716.6 ms ±   3.4 ms    [User: 1075.7 ms, System: 140.5 ms]
  Range (min … max):   710.6 ms … 723.7 ms    10 runs

Benchmark 2: node --test --test-concurrency=1 bench/unit.tape.js
  Time (mean ± σ):     652.6 ms ±   4.2 ms    [User: 965.6 ms, System: 133.8 ms]
  Range (min … max):   647.5 ms … 661.5 ms    10 runs

Benchmark 3: node bin/yieldx.js bench/unit.yield.js
  Time (mean ± σ):      37.6 ms ±   1.0 ms    [User: 35.3 ms, System: 7.6 ms]
  Range (min … max):    35.6 ms …  42.1 ms    74 runs

Summary
  node bin/yieldx.js bench/unit.yield.js ran
   17.36 ± 0.49 times faster than node --test --test-concurrency=1 bench/unit.tape.js
   19.06 ± 0.53 times faster than node --test --test-concurrency=1 bench/unit.bdd.js
```

##  Heavy CPU Multi-Processing
Goal: CPU-bound tasks block the event loop. This proves that node's single-threaded runner falters. This test should be used along with another one to test to check worker_threads or child_process is not blocking other tests `yieldx -p N` with `N > 1`
```bash
hyperfine --warmup 2 "node --test --test-concurrency=1 bench/crypto.bdd.js" "node --test --test-concurrency=1 bench/crypto.tape.js" "node bin/yieldx.js bench/crypto.yield.js"
```
```text
Benchmark 1: node --test --test-concurrency=1 bench/crypto.bdd.js
  Time (mean ± σ):     911.7 ms ±   3.2 ms    [User: 914.5 ms, System: 16.2 ms]
  Range (min … max):   907.7 ms … 916.9 ms    10 runs

Benchmark 2: node --test --test-concurrency=1 bench/crypto.tape.js
  Time (mean ± σ):     915.3 ms ±   4.7 ms    [User: 919.2 ms, System: 15.6 ms]
  Range (min … max):   909.1 ms … 921.2 ms    10 runs

Benchmark 3: node bin/yieldx.js bench/crypto.yield.js
  Time (mean ± σ):     881.7 ms ±   5.3 ms    [User: 873.9 ms, System: 8.1 ms]
  Range (min … max):   874.4 ms … 892.6 ms    10 runs

Summary
  node bin/yieldx.js bench/crypto.yield.js ran
    1.03 ± 0.01 times faster than node --test --test-concurrency=1 bench/crypto.bdd.js
    1.04 ± 0.01 times faster than node --test --test-concurrency=1 bench/crypto.tape.js
```

## The Infinite Live Stream Paradigm
Goal: A live data stream emitting 1,000 events asynchronously over time.
Gotcha: Legacy runners must buffer the entire stream into memory first using Top-Level Await, blocking the runner from starting! yieldx tests them in real-time as they arrive. (would something native like Array.fromAsync() be faster)

```bash
hyperfine --warmup 2 "node --test --test-concurrency=1 bench/stream.bdd.js" "node --test --test-concurrency=1 bench/stream.tape.js" "node bin/yieldx.js bench/stream.yield.js"
```
```text
Benchmark 1: node --test --test-concurrency=1 bench/stream.bdd.js
  Time (mean ± σ):      1.296 s ±  0.007 s    [User: 0.259 s, System: 0.041 s]
  Range (min … max):    1.287 s …  1.304 s    10 runs

Benchmark 2: node --test --test-concurrency=1 bench/stream.tape.js
  Time (mean ± σ):      1.298 s ±  0.006 s    [User: 0.258 s, System: 0.041 s]
  Range (min … max):    1.289 s …  1.305 s    10 runs

Benchmark 3: node bin/yieldx.js bench/stream.yield.js
  Time (mean ± σ):      1.209 s ±  0.003 s    [User: 0.079 s, System: 0.026 s]
  Range (min … max):    1.204 s …  1.215 s    10 runs

Summary
  node bin/yieldx.js bench/stream.yield.js ran
    1.07 ± 0.01 times faster than node --test --test-concurrency=1 bench/stream.bdd.js
    1.07 ± 0.01 times faster than node --test --test-concurrency=1 bench/stream.tape.js
```

## Database Integration & Isolation
Goal: Test structural teardown. BDD uses magical global array hooks (beforeEach). Tape requires messy nested promises. yieldx uses native ECMAScript block-scoping (try/finally).

```bash
hyperfine --warmup 2 "node --test --test-concurrency=1 bench/db.bdd.js" "node --test --test-concurrency=1 bench/db.tape.js" "node bin/yieldx.js bench/db.yield.js"
```
```text
Benchmark 1: node --test --test-concurrency=1 bench/db.bdd.js
  Time (mean ± σ):      67.5 ms ±   1.5 ms    [User: 83.1 ms, System: 13.0 ms]
  Range (min … max):    65.5 ms …  71.7 ms    42 runs

Benchmark 2: node --test --test-concurrency=1 bench/db.tape.js
  Time (mean ± σ):      67.9 ms ±   1.4 ms    [User: 83.6 ms, System: 13.1 ms]
  Range (min … max):    65.6 ms …  71.5 ms    41 runs

Benchmark 3: node bin/yieldx.js bench/db.yield.js
  Time (mean ± σ):      23.6 ms ±   0.9 ms    [User: 19.7 ms, System: 4.4 ms]
  Range (min … max):    21.7 ms …  26.3 ms    113 runs

Summary
  node bin/yieldx.js bench/db.yield.js ran
    2.86 ± 0.13 times faster than node --test --test-concurrency=1 bench/db.bdd.js
    2.87 ± 0.13 times faster than node --test --test-concurrency=1 bench/db.tape.js
```

# I/O Multiplexing & Event Loop Concurrency
Goal: 1,000 delayed I/O tasks taking 10ms each. Single-threaded node:test takes ~10 seconds. yieldx -c 1000 finishes in ~15ms by overlapping the event-loop callbacks perfectly.

```bash
hyperfine --warmup 2 "node --test --test-concurrency=1 bench/io.bdd.js" "node --test --test-concurrency=1 bench/io.tape.js" "node bin/yieldx.js bench/io.yield.js"
```
```text
Benchmark 1: node --test --test-concurrency=1 bench/io.bdd.js
  Time (mean ± σ):     139.0 ms ±   0.9 ms    [User: 233.2 ms, System: 30.0 ms]
  Range (min … max):   136.6 ms … 140.4 ms    21 runs

Benchmark 2: node --test --test-concurrency=1 bench/io.tape.js
  Time (mean ± σ):     139.8 ms ±   1.6 ms    [User: 230.8 ms, System: 30.9 ms]
  Range (min … max):   136.8 ms … 142.8 ms    21 runs

Benchmark 3: node bin/yieldx.js bench/io.yield.js
  Time (mean ± σ):      37.9 ms ±   1.1 ms    [User: 28.0 ms, System: 5.7 ms]
  Range (min … max):    36.0 ms …  40.7 ms    74 runs

Summary
  node bin/yieldx.js bench/io.yield.js ran
    3.66 ± 0.11 times faster than node --test --test-concurrency=1 bench/io.bdd.js
    3.69 ± 0.11 times faster than node --test --test-concurrency=1 bench/io.tape.js
```

---

## Parallel execution
Goal: Verify multicore performance holds up.

```bash
hyperfine --warmup 2 "node --test --test-concurrency=4 bench/*.bdd.js" "node --test --test-concurrency=4 bench/*.tape.js" "node bin/yieldx.js -p 4 bench/*.yield.js"
```
```text
Benchmark 1: node --test --test-concurrency=4 bench/*.bdd.js
  Time (mean ± σ):      4.129 s ±  0.050 s    [User: 7.913 s, System: 0.890 s]
  Range (min … max):    4.067 s …  4.251 s    10 runs

Benchmark 2: node --test --test-concurrency=4 bench/*.tape.js
  Time (mean ± σ):      3.837 s ±  0.045 s    [User: 7.529 s, System: 0.852 s]
  Range (min … max):    3.782 s …  3.922 s    10 runs

Benchmark 3: node bin/yieldx.js -p 4 bench/*.yield.js
  Time (mean ± σ):      1.194 s ±  0.010 s    [User: 1.269 s, System: 0.066 s]
  Range (min … max):    1.179 s …  1.209 s    10 runs

Summary
  node bin/yieldx.js -p 4 bench/*.yield.js ran
    3.21 ± 0.05 times faster than node --test --test-concurrency=4 bench/*.tape.js
    3.46 ± 0.05 times faster than node --test --test-concurrency=4 bench/*.bdd.js
```

## Best performing single core vs multi core comparison
Goal: Verify that our worker threads are not degrading performance.
```bash
hyperfine --warmup 2 "node --test --test-concurrency=2 bench/stress.bdd.js bench/unit.bdd.js" "node --test --test-concurrency=2 bench/stress.tape.js bench/unit.tape.js" "node bin/yieldx.js -p 2 bench/stress.yield.js bench/unit.yield.js"
```
```text
Benchmark 1: node --test --test-concurrency=4 bench/stress.bdd.js bench/unit.bdd.js
  Time (mean ± σ):      4.620 s ±  0.099 s    [User: 7.085 s, System: 1.039 s]
  Range (min … max):    4.416 s …  4.789 s    10 runs

Benchmark 2: node --test --test-concurrency=4 bench/stress.tape.js bench/unit.tape.js
  Time (mean ± σ):      4.353 s ±  0.054 s    [User: 6.714 s, System: 1.020 s]
  Range (min … max):    4.271 s …  4.422 s    10 runs

Benchmark 3: node bin/yieldx.js -p 4 bench/stress.yield.js bench/unit.yield.js
  Time (mean ± σ):     168.4 ms ±   1.2 ms    [User: 264.0 ms, System: 40.1 ms]
  Range (min … max):   167.0 ms … 171.1 ms    17 runs

Summary
  node bin/yieldx.js -p 4 bench/stress.yield.js bench/unit.yield.js ran
   25.85 ± 0.37 times faster than node --test --test-concurrency=4 bench/stress.tape.js bench/unit.tape.js
   27.43 ± 0.62 times faster than node --test --test-concurrency=4 bench/stress.bdd.js bench/unit.bdd.js
```

## Info
- Benchmark tool **Hyperfine v1.20.0**
- Benchark runtime **Node.js v24.16.0**
- Benchmark environment **MacBook M4Pro 24GB**
