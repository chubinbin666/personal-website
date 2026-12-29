set -e
lab=$(node integrate.mjs "$1")
node stock.test.mjs "$lab" --serve &
pid=$!
trap 'kill "$pid"' EXIT
python lab.py "$lab" "$2"
