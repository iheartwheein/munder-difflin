#!/usr/bin/env node
'use strict';
/**
 * disable-node-pty-spectre.cjs — DPA fork build fix.
 *
 * node-pty's binding.gyp sets `SpectreMitigation: Spectre`, which requires the
 * VS "Spectre-mitigated libraries" component (MSB8020 otherwise). This tool
 * removes that one attribute before electron-rebuild so the fork builds with a
 * stock VS Build Tools (C++ workload) install — no extra component, no UAC.
 *
 * Security note: Spectre mitigation is a speculative-execution hardening for
 * the compiled addon. node-pty is a local terminal addon running the user's
 * own CLIs; removing /Qspectre keeps CFG (/guard:cf), /sdl and /DYNAMICBASE
 * intact and is the standard workaround for this exact MSB8020. If you prefer
 * the mitigated build, install the component instead and delete this hook:
 *   Microsoft.VisualStudio.Component.VC.14.44.17.14.x86.x64.Spectre
 *
 * Idempotent: no-op when the attribute is already gone.
 */
const { readFileSync, writeFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');

const gyp = join(__dirname, '..', 'node_modules', 'node-pty', 'binding.gyp');
if (!existsSync(gyp)) {
  console.log('[disable-node-pty-spectre] binding.gyp not found — nothing to do');
  process.exit(0);
}

const src = readFileSync(gyp, 'utf8');
const pattern = /'msvs_configuration_attributes':\s*\{\s*'SpectreMitigation':\s*'Spectre'\s*\},?\s*/;

if (!pattern.test(src)) {
  console.log('[disable-node-pty-spectre] already patched (or no Spectre attribute) — nothing to do');
  process.exit(0);
}

const out = src.replace(pattern, '');
writeFileSync(gyp, out, 'utf8');
console.log('[disable-node-pty-spectre] removed SpectreMitigation from node-pty binding.gyp (MSB8020 workaround)');
