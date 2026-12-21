#!/usr/bin/env bash
# Runs a heavy command while holding one of three slots, so parallel workers do not overload the machine.
D=/tmp/wreckline-locks; mkdir -p "$D"
while :; do
  for i in 1 2 3; do
    exec 9>"$D/slot$i"
    if flock -n 9; then "$@"; exit $?; fi
    exec 9>&-
  done
  sleep 0.7
done
