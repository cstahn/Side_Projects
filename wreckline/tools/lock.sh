#!/usr/bin/env bash
# Runs a heavy command while holding one of four slots, so parallel workers do not overload the machine. First come, first served.
# WL_LEAD=1 skips the queue and runs at normal priority (for the person joining everything up).
if [ -n "$WL_LEAD" ]; then exec "$@"; fi
D=/tmp/wreckline-locks; mkdir -p "$D/queue"; ME="$D/queue/$(date +%s%N)-$$"; : > "$ME"; trap 'rm -f "$ME"' EXIT
while :; do
  first=; for t in "$D"/queue/*; do p=${t##*-}; if kill -0 "$p" 2>/dev/null; then first=$t; break; else rm -f "$t"; fi; done # tickets of the dead do not count
  if [ "$first" = "$ME" ]; then
    for i in 1 2 3 4; do
      exec 9>"$D/slot$i"
      if flock -n 9; then rm -f "$ME"; nice -n 12 "$@"; exit $?; fi
      exec 9>&-
    done
  fi
  sleep 0.7
done
