#!/usr/bin/env node
/**
 * Khronos glTF 2.0 zero-issue validator for local .glb files.
 *
 * Uses maxIssues: 0 (no truncation) and explicitly blocks external URI fetches.
 *
 * Usage:
 *   node scripts/validate_glb.cjs <model.glb> [more.glb ...] [--out report.json] [--validator /path/to/gltf-validator]
 *
 * Install dependency once:
 *   npm install --no-save gltf-validator
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

function parseArgs(argv) {
  const files = [];
  let outPath = null;
  let validatorSpec = 'gltf-validator';
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out' && i + 1 < argv.length) {
      outPath = argv[++i];
    } else if (arg === '--validator' && i + 1 < argv.length) {
      validatorSpec = argv[++i];
    } else if (arg === '-h' || arg === '--help') {
      process.stdout.write(
        'Usage: node validate_glb.cjs <model.glb> [...] [--out report.json] [--validator path]\n'
      );
      process.exit(0);
    } else {
      files.push(arg);
    }
  }
  if (files.length === 0) {
    throw new Error('Provide at least one .glb file path.');
  }
  return { files, outPath, validatorSpec };
}

function loadValidator(spec) {
  try {
    return require(spec.startsWith('.') || path.isAbsolute(spec) ? path.resolve(spec) : spec);
  } catch (err) {
    throw new Error(
      `Could not load "${spec}". Install it with "npm install --no-save gltf-validator" or pass --validator <path>. (${err.message})`
    );
  }
}

async function main() {
  const { files, outPath, validatorSpec } = parseArgs(process.argv.slice(2));
  const validator = loadValidator(validatorSpec);
  const reports = [];
  let failed = 0;

  for (const filePath of files) {
    const resolved = path.resolve(filePath);
    const bytes = fs.readFileSync(resolved);
    if (bytes.length < 12 || bytes.subarray(0, 4).toString('ascii') !== 'glTF') {
      failed += 1;
      const summary = { file: filePath, passed: false, reason: 'invalid_glb_header' };
      reports.push(summary);
      process.stdout.write(JSON.stringify(summary) + '\n');
      continue;
    }

    const report = await validator.validateBytes(new Uint8Array(bytes), {
      uri: path.basename(resolved),
      maxIssues: 0,
      externalResourceFunction: async () => {
        throw new Error('External URI resources are forbidden in self-contained GLB QA.');
      },
    });

    const issues = report.issues || {};
    const passed =
      (issues.numErrors || 0) === 0 &&
      (issues.numWarnings || 0) === 0 &&
      issues.truncated !== true;
    if (!passed) failed += 1;

    const summary = {
      file: filePath,
      validator: typeof validator.version === 'function' ? validator.version() : 'unknown',
      passed,
      numErrors: issues.numErrors || 0,
      numWarnings: issues.numWarnings || 0,
      numInfos: issues.numInfos || 0,
      numHints: issues.numHints || 0,
      truncated: Boolean(issues.truncated),
      vertices: report.info ? report.info.totalVertexCount : null,
      triangles: report.info ? report.info.totalTriangleCount : null,
      firstProblems: (issues.messages || [])
        .filter((m) => m.severity === 0 || m.severity === 1)
        .slice(0, 10)
        .map((m) => ({ severity: m.severity, code: m.code, message: m.message, pointer: m.pointer })),
    };
    reports.push({ ...summary, report });
    process.stdout.write(JSON.stringify(summary) + '\n');
  }

  if (outPath) {
    fs.writeFileSync(path.resolve(outPath), JSON.stringify(reports, null, 2) + '\n', 'utf8');
  }
  if (failed > 0) process.exitCode = 2;
}

main().catch((err) => {
  process.stderr.write(`Error: ${err.message}\n`);
  process.exitCode = 1;
});
