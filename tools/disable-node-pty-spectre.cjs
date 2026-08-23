#!/usr/bin/env node
'use strict';
/**
 * disable-node-pty-spectre.cjs — DPA fork build fix.
 *
 * Two Spectre sources block the node-pty native rebuild on a stock VS Build
 * Tools install (MSB8020):
 *   1. node-pty's binding.gyp sets `SpectreMitigation: Spectre`; and
 *   2. the vendored node-addon-api package SHIPS pre-generated .vcxproj
 *      templates that hard-code `<SpectreMitigation>Spectre</SpectreMitigation>`.
 * This tool removes both before electron-rebuild.
 *
 * Security note: Spectre mitigation is a speculative-execution hardening for
 * the compiled addon. node-pty is a local terminal addon running the user's
 * own CLIs; removing /Qspectre keeps CFG (/guard:cf), /sdl and /DYNAMICBASE
 * intact and is the standard workaround for this exact MSB8020. If you prefer
 * the mitigated build, install the component instead and delete this hook:
 *   Microsoft.VisualStudio.Component.VC.14.44.17.14.x86.x64.Spectre
 *
 * Idempotent: no-op when everything is already stripped.
 */
const { readFileSync, writeFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');

const MODULE_DIR = join(__dirname, '..', 'node_modules');

function stripFile(rel, pattern, message) {
  const p = join(MODULE_DIR, rel);
  if (!existsSync(p)) return false;
  const src = readFileSync(p, 'utf8');
  if (!pattern.test(src)) return false;
  writeFileSync(p, src.replace(pattern, ''), 'utf8');
  console.log(`[disable-node-pty-spectre] ${message}`);
  return true;
}

let touched = 0;

// 1. binding.gyp: drop the msvs_configuration_attributes block that requests Spectre.
if (stripFile(
  join('node-pty', 'binding.gyp'),
  /'msvs_configuration_attributes':\s*\{\s*'SpectreMitigation':\s*'Spectre'\s*\},?\s*/,
  'removed SpectreMitigation from node-pty binding.gyp'
)) touched++;

// 2. Shipped vcxproj templates (vendored node-addon-api inside node-pty, and the
//    top-level node-addon-api package): strip the SpectreMitigation property line.
const vcxPattern = /[ \t]*<SpectreMitigation>Spectre<\/SpectreMitigation>\r?\n?/;
for (const root of ['node-pty/node-addon-api', 'node-addon-api']) {
  const dir = join(MODULE_DIR, root);
  if (!existsSync(dir)) continue;
  const { readdirSync } = require('node:fs');
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.vcxproj') && stripFile(p.replace(MODULE_DIR + '\\', '').replace(MODULE_DIR + '/', ''), vcxPattern, `stripped SpectreMitigation from ${p.replace(MODULE_DIR, 'node_modules')}`)) touched++;
    }
  };
  walk(dir);
}

// 3. winpty's gyp (node-pty's bundled dependency): drop its SpectreMitigation
//    attributes (two occurrences) so the generated winpty projects build with
//    stock libraries.
if (stripFile(
  join('node-pty', 'deps', 'winpty', 'src', 'winpty.gyp'),
  /'SpectreMitigation':\s*'Spectre',?\r?\n?/g,
  'removed SpectreMitigation from winpty.gyp'
)) touched++;

if (touched === 0) console.log('[disable-node-pty-spectre] nothing to strip — already patched');

