#!/bin/sh
# Regenera lib/three-bundle.js (three.js r160 + postproceso, cielo y utilidades) como script clásico.
set -e
D=$(mktemp -d); cp "$(dirname "$0")/three-bundle-entry.js" "$D/entry.js"; cd "$D"
npm init -y >/dev/null && npm i three@0.160.0 esbuild@0.24.0 >/dev/null
npx esbuild entry.js --bundle --minify --format=iife --legal-comments=eof --outfile="$OLDPWD/../lib/three-bundle.js"
