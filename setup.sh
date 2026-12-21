#!/bin/bash
set -euo pipefail
revision=35b223035dc0f99287838ed3d51f9ac373877ffe
mkdir -p .cache/archify
curl -fsSL "https://codeload.github.com/tt-a1i/archify/tar.gz/$revision" | tar xz -C .cache/archify --strip-components=1
