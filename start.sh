#!/usr/bin/env bash
# Starts the backend and the shop together: ./start.sh. Ctrl+C stops both.
set -u
cd "$(dirname "$0")" || exit 1

in_use() { (: <"/dev/tcp/localhost/$1") 2>/dev/null; }

# On any other port the backend refuses the shop, so don't let Astro pick the next free one.
for port in 4500 4321; do
  if in_use "$port"; then
    echo "Port $port is already in use. Is the shop already running? Stop it first, then try again."
    exit 1
  fi
done

for folder in . backend; do
  [ -d "$folder/node_modules" ] || npm --prefix "$folder" ci || exit 1
done

# When one stops, or on Ctrl+C, the other one stops too. npm doesn't pass a stop on to what it started,
# so each of the two gets a process group of its own (set -m), and the whole group is stopped.
set -m
stop_both() {
  trap - EXIT
  for group in $(jobs -p); do kill -- "-$group" 2>/dev/null; done
  wait
}
trap stop_both EXIT
trap 'exit 0' INT TERM HUP

npm --prefix backend run dev </dev/null &
for _ in {1..30}; do
  in_use 4500 && break
  sleep 0.5
done
if ! in_use 4500; then
  echo "The backend didn't start. The reason is in the lines above."
  exit 1
fi

# --ignore-lock keeps it in this window, also when an AI tool runs this script.
npm run dev -- --ignore-lock </dev/null &
echo "Shop: http://localhost:4321   Admin: http://localhost:4321/admin/   Stop both: Ctrl+C"
wait -n
echo "One of the two stopped, so the other one is stopped too."
exit 1
