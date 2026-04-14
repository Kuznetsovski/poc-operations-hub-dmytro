#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "Cleaning old dependencies..."
rm -rf node_modules bun.lock package-lock.json

echo "Installing dependencies..."
bun install

echo "Removing macOS quarantine flag from Rollup native module (if present)..."
xattr -dr com.apple.quarantine node_modules/@rollup/rollup-darwin-arm64 2>/dev/null || true

echo "Starting dev server..."
bun run dev
