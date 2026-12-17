#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist/server dist/.openai
node -e 'const fs=require("fs");fs.writeFileSync("worker/index.js","const PAGE="+JSON.stringify(fs.readFileSync("worker/page.html","utf8"))+";\n"+fs.readFileSync("worker/engine.js","utf8")+"\n"+fs.readFileSync("worker/tournaments.js","utf8")+"\n"+fs.readFileSync("worker/api.js","utf8"))'
cp worker/index.js dist/server/index.js
cp -r drizzle dist/drizzle
