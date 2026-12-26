r-phone notes
- 18:25 tools/phone.mjs session + parts() in tools/lib/webkit.mjs written, not yet run. Frozen copy: /dev/shm/tlc/r-phone/base (de208f8), v0.3.1: /dev/shm/tlc/r-phone/web31, build of base: web0 (waits in the lock queue)
- cages: typed arrays live in a 64 GB cage in smaps, malloc of the software graphics in [heap]
- 18:35 item 5 done: rocket whose mark is an open house (RECIPES[kind].solid) goes off at the mark; 83 of 84 shots at petrol/carwash/scaffold bring it down within 2 rockets (scratch test base/tests/zz-phone-petrol). Before-run: job 34
- physics.ts ray(): asks Rapier raw, no callback per shape: 9.9 > 6 us a ray, same answers (raybench.mjs)
- gfx.ts kinds(): sprites + plain triangle for pressed-only materials (veil, road); props.ts: loose list in doubling sizes; load.mjs draws every picture
- Chrome MB/s is mostly boxed numbers that Safari does not make: measure with alloc.mjs (JSC_logGC + $vm.gc)
