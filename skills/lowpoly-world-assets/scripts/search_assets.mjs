#!/usr/bin/env node
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const dataset = 'https://huggingface.co/datasets/daftAI2026/lowpoly-world-assets';
const base = dataset + '/resolve/main/';
const legacy = 'https://huggingface.co/datasets/daftAI2026/3d-assets/resolve/main/';
const cache = join(tmpdir(), 'lowpoly-world-catalog-cache');
const ttl = 15 * 60 * 1000;
const digestPattern = /^[a-f0-9]{64}$/;
const extensions = { glb: 'glb', blend: 'blend', preview: 'png' };

const help = `Lowpoly World assets · Node 18+

Usage: node scripts/search_assets.mjs <command> [options]

  search <query> [--category <substr>] [--max-tris <int>] [--limit <int>] [--json]
  info <LPW-ID> [--json]
  categories [--json]
  download <LPW-ID...> --out <dir> [--format glb|blend|preview|all]

Search English or Chinese names, IDs, categories and tags. All terms must match.
The default limit is 10. The triangle ceiling is inclusive.
Downloads default to GLB. Use an empty directory to avoid file conflicts.

  --refresh  Fetch a fresh pointer and snapshot instead of using the cache.
  --help     Show this help without accessing the network.

Examples:
  node scripts/search_assets.mjs search "dining chair" --max-tris 1000
  node scripts/search_assets.mjs info LPW-00003 --json
  node scripts/search_assets.mjs download LPW-00003 --out public/models`;

function parseArgs(args) {
  const allowed = {
    search: ['category', 'max-tris', 'limit', 'json'],
    info: ['json'],
    categories: ['json'],
    download: ['out', 'format'],
  };
  const [command, ...rest] = args;
  if (!Object.hasOwn(allowed, command)) throw new Error('Expected a command. See --help.');
  const options = {};
  const words = [];
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (!arg.startsWith('-')) {
      if (!arg.trim()) throw new Error('Empty argument.');
      words.push(arg.trim());
      continue;
    }
    const key = arg.slice(2);
    if (!arg.startsWith('--') || !(key === 'refresh' || allowed[command].includes(key))) {
      throw new Error(`Unexpected option: ${arg}`);
    }
    if (Object.hasOwn(options, key)) throw new Error(`Repeated option: ${arg}`);
    if (key === 'json' || key === 'refresh') {
      options[key] = true;
      continue;
    }
    const value = rest[++i];
    if (!value?.trim() || value.startsWith('-')) throw new Error(`Expected a value for ${arg}.`);
    if (key === 'limit' || key === 'max-tris') {
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(+value) || (key === 'limit' && !+value)) {
        throw new Error(`Invalid integer for ${arg}: ${value}`);
      }
      options[key] = Number(value);
    } else options[key] = value;
  }
  if (command === 'categories' && words.length) throw new Error('categories takes no arguments.');
  if (command === 'search' && !normalize(words.join(' '))) throw new Error('Expected a search query.');
  if (command === 'info' && words.length !== 1) throw new Error('Expected one asset ID.');
  if (command === 'download') {
    if (!words.length || !options.out) throw new Error('Expected asset IDs and --out <dir>.');
    options.format ??= 'glb';
    if (options.format !== 'all' && !Object.hasOwn(extensions, options.format)) {
      throw new Error('Expected --format glb, blend, preview or all.');
    }
  }
  return { command, words, options };
}

async function fetchBytes(url) {
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(90000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

async function readCache(name, maxAge = Infinity) {
  const path = join(cache, name);
  try {
    const age = Date.now() - (await stat(path)).mtimeMs;
    if (age >= 0 && age < maxAge) return await readFile(path);
  } catch {
    // A missing or unreadable cache is a miss.
  }
}

async function writeCache(name, bytes) {
  const temp = join(cache, randomUUID());
  try {
    await mkdir(cache, { recursive: true, mode: 0o700 });
    await writeFile(temp, bytes, { flag: 'wx', mode: 0o600 });
    await rename(temp, join(cache, name));
  } catch {
    // A read-only cache must not block a verified result.
  }
}

function parsePointer(bytes) {
  const pointer = JSON.parse(bytes);
  const { schema_version, count, index_path, index_sha256 } = pointer;
  if (schema_version !== 2 || !Number.isSafeInteger(count) || count < 0 ||
      typeof index_path !== 'string' || !/^catalog\/v1\/releases\/[a-f0-9]{20}\/catalog\.json$/.test(index_path) ||
      typeof index_sha256 !== 'string' || !digestPattern.test(index_sha256) ||
      index_path !== `catalog/v1/releases/${index_sha256.slice(0, 20)}/catalog.json`) {
    throw new Error('Invalid V2 catalog pointer: check the count, index path and SHA256.');
  }
  return pointer;
}

function datasetUrl(value) {
  const url = new URL(value);
  if (url.href.startsWith(legacy)) return datasetUrl(base + url.href.slice(legacy.length));
  if (!url.href.startsWith(base) || /%2f|%5c/i.test(url.pathname)) {
    throw new Error('Asset URL is outside the public dataset.');
  }
  return url.href;
}

const isCount = n => Number.isSafeInteger(n) && n >= 0;
const isText = s => typeof s === 'string' && s.length > 0;

function parseSnapshot(bytes, count) {
  const snapshot = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  const { assets } = snapshot;
  if (snapshot.schema_version !== 2 || snapshot.count !== count ||
      !Array.isArray(assets) || assets.length !== count) {
    throw new Error('Invalid V2 snapshot or catalog count mismatch.');
  }
  const ids = new Set();
  for (const a of assets) {
    a.tags ??= [];
    a.preview_urls ??= [];
    const dims = a.dimensions_m;
    if (!isText(a.id) || !/^LPW-\d+$/.test(a.id) || ids.has(a.id) || !isText(a.name_en) ||
        !isText(a.source_sha256) || !digestPattern.test(a.source_sha256) ||
        ![a.name_zh, a.category, a.license].every(v => v == null || typeof v === 'string') ||
        !Array.isArray(a.tags) || !a.tags.every(tag => typeof tag === 'string') ||
        !Array.isArray(a.preview_urls) ||
        ![a.triangles, a.vertices, a.file_size_bytes].every(v => v == null || isCount(v)) ||
        (dims != null && (!Array.isArray(dims) || dims.length !== 3 ||
          !dims.every(n => Number.isFinite(n) && n >= 0)))) {
      throw new Error(`Invalid or duplicate catalog asset: ${a.id}`);
    }
    ids.add(a.id);
    for (const key of ['glb_url', 'blend_url', 'preview_url', 'metadata_url', 'prompt_url', 'settings_url']) {
      a[key] = a[key] == null || a[key] === '' ? null : datasetUrl(a[key]);
    }
    a.preview_urls = a.preview_urls.map(datasetUrl);
  }
  return assets;
}

async function loadAssets(refresh) {
  let pointer;
  const cached = !refresh && await readCache('latest.json', ttl);
  if (cached) {
    try { pointer = parsePointer(cached); } catch { /* Re-fetch damaged pointers. */ }
  }
  const fresh = !pointer;
  if (fresh) pointer = parsePointer(await fetchBytes(base + 'catalog/v1/latest.json'));
  const { index_path, index_sha256, count } = pointer;
  const name = index_sha256 + '.json';
  const verified = bytes => createHash('sha256').update(bytes).digest('hex') === index_sha256;
  let bytes = !refresh && await readCache(name);
  const download = !bytes || !verified(bytes);
  if (download) {
    bytes = await fetchBytes(base + index_path);
    if (!verified(bytes)) throw new Error('Catalog SHA256 mismatch.');
  }
  const assets = parseSnapshot(bytes, count);
  if (download) await writeCache(name, bytes);
  if (fresh) await writeCache('latest.json', JSON.stringify(pointer));
  return assets;
}

// Translate catalog labels for discovery without changing the original metadata.
const labels = new Map(Object.entries({
  家具: 'Furniture', 座椅: 'Seating', 桌台: 'Tables', 收纳: 'Storage', 床具: 'Beds',
  家居: 'Household', 灯具: 'Lighting', 厨房: 'Kitchen', 烹饪器具: 'Cookware',
  餐饮器皿: 'Tableware', 清洁用品: 'Cleaning', 浴室: 'Bathroom',
  个人用品: 'Accessories', 服装: 'Clothing', 鞋包: 'Shoes and bags',
  建筑: 'Architecture', 住宅: 'Residential', 公共与商业: 'Public and commercial',
  宗教与历史: 'Religious and historic', 屋顶构件: 'Roof parts', 门窗构件: 'Doors and windows',
  楼梯与通行构件: 'Stairs and access', 柱梁与承重构件: 'Columns and beams', 墙面与围护构件: 'Walls',
  植物: 'Plants', 阔叶树: 'Broadleaf trees', 针叶树: 'Conifers', 棕榈及大型叶丛: 'Palms and foliage',
  多肉与仙人掌: 'Succulents and cacti', 花卉: 'Flowers', 草本蕨类: 'Herbs and ferns', 藤本: 'Vines',
  自然: 'Nature', 真菌: 'Fungi', 岩石地貌: 'Rocks', 洞穴矿晶: 'Caves and crystals',
  水冰地貌: 'Water and ice', 陆地地表: 'Terrain',
  食材: 'Produce', 肉质水果: 'Fruit', 根茎与瓜菜: 'Roots and gourds', 叶菜与花菜: 'Leafy vegetables',
  籽荚坚果: 'Seeds and nuts', 动物: 'Animals', 有蹄与大型哺乳类: 'Large mammals',
  小型哺乳类: 'Small mammals', 灵长与啮齿: 'Primates and rodents', 鸟类水鸟: 'Water birds',
  鸟类陆鸟: 'Land birds', 鸟类及小型翼兽: 'Birds and bats', 爬行动物与两栖类: 'Reptiles and amphibians',
  鱼类: 'Fish', 海洋无脊椎: 'Marine invertebrates', 甲壳贝类: 'Shellfish', 昆虫节肢: 'Insects and arthropods',
  食品: 'Food', 面包与烘焙: 'Bakery', 面点与米食: 'Dough and rice', 意面与异国面点: 'Pasta',
  餐食组合: 'Meals', 甜点糖果: 'Desserts and candy', 特色甜食: 'Specialty sweets',
  交通: 'Transport', 公路客货车辆: 'Road vehicles', 轻型与人力车辆: 'Light vehicles',
  轨道及索道: 'Rail and cable', 船舶与航空: 'Ships and aircraft', 工业: 'Industry',
  土方与施工机械: 'Construction machinery', 机床: 'Machine tools', 输送与仓储: 'Conveyors and storage',
  流体与处理设备: 'Fluid equipment', 科学: 'Science', 观测与实验仪器: 'Lab instruments',
}));

const categoryPath = a => (a.category || 'Uncategorized').split(/\s*[/>]\s*/).join('/');
const english = path => path.split('/').map(part => labels.get(part) ?? part).join('/');
const normalize = s => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function categories(assets) {
  const counts = new Map();
  for (const a of assets) {
    const path = categoryPath(a);
    const top = path.split('/')[0];
    for (const key of new Set([top, path])) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].map(([category, count]) => ({ category, label: english(category), count }))
    .sort((a, b) => a.label.localeCompare(b.label, 'en'));
}

function search(assets, query, options) {
  const phrase = normalize(query);
  const terms = [...new Set(phrase.split(' '))];
  const filter = normalize(options.category ?? '');
  const hits = [];
  for (const a of assets) {
    if (options['max-tris'] != null && (a.triangles == null || a.triangles > options['max-tris'])) continue;
    const path = categoryPath(a);
    const paths = [path, english(path)].map(normalize);
    if (!paths.some(p => p.includes(filter))) continue;
    const names = [a.id, a.name_en, a.name_zh ?? ''].map(normalize);
    const tokens = new Set(names.flatMap(name => name.split(' ')));
    const tags = a.tags.map(normalize);
    const weights = terms.map(term => {
      if (tokens.has(term)) return 8;
      if (names.some(n => n.includes(term))) return 5;
      if (tags.some(t => t.includes(term))) return 3;
      return paths.some(p => p.includes(term)) ? 1 : 0;
    });
    if (weights.includes(0)) continue;
    const bonus = names.includes(phrase) ? 100 : names.some(n => n.includes(phrase)) ? 10 : 0;
    hits.push({ asset: a, score: weights.reduce((sum, n) => sum + n, bonus) });
  }
  hits.sort((a, b) => b.score - a.score || a.asset.id.localeCompare(b.asset.id));
  return hits.slice(0, options.limit ?? 10).map(hit => hit.asset);
}

async function download(assets, { out, format }) {
  const formats = format === 'all' ? Object.keys(extensions) : [format];
  const files = assets.flatMap(a => {
    const slug = normalize(a.name_en).replace(/ /g, '-') || 'model';
    return formats.map(type => {
      const url = a[type + '_url'];
      if (!url) throw new Error(`${a.id} has no ${type} URL.`);
      return { url, path: resolve(out, `${a.id}-${slug}.${extensions[type]}`) };
    });
  });
  await mkdir(out, { recursive: true });
  for (const { url, path } of files) {
    const bytes = await fetchBytes(url);
    if (!bytes.length) throw new Error(`Empty file: ${url}`);
    await writeFile(path, bytes, { flag: 'wx' });
    console.log(path);
  }
  console.log(`Credit daftAI / Lowpoly World (${dataset}) under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Indicate any changes.`);
}

async function main(args) {
  if (args.includes('--help') || args.includes('-h')) return console.log(help);
  const { command, options, words } = parseArgs(args);
  const assets = await loadAssets(options.refresh);
  const json = value => console.log(JSON.stringify(value, null, 2));
  if (command === 'categories') {
    const rows = categories(assets);
    if (options.json) return json(rows);
    for (const { category, label, count } of rows) {
      const indent = category.includes('/') ? '  ' : '';
      console.log(`${indent}${label}${label === category ? '' : ' (' + category + ')'}: ${count}`);
    }
    return;
  }
  if (command === 'search') {
    const hits = search(assets, words.join(' '), options);
    if (options.json) return json(hits);
    if (!hits.length) return console.log('No matching assets.');
    for (const a of hits) {
      const size = a.dimensions_m ? a.dimensions_m.join(' × ') + ' m' : 'unknown size';
      console.log(`${a.id}  ${a.name_en}  ${a.name_zh ?? ''}  | ${english(categoryPath(a))} | ${a.triangles ?? '?'} tris | ${size}`);
    }
    return;
  }
  const selected = [...new Set(words.map(w => w.toUpperCase()))].map(id => {
    const asset = assets.find(a => a.id === id);
    if (!asset) throw new Error(`Unknown asset ID: ${id}`);
    return asset;
  });
  if (command === 'download') return download(selected, options);
  if (options.json) return json(selected[0]);
  for (const [key, value] of Object.entries(selected[0])) {
    console.log(`${key}: ${Array.isArray(value) ? value.join(', ') : value ?? 'unknown'}`);
  }
}

main(process.argv.slice(2)).catch(error => {
  console.error(`Error: ${error.message}${error.cause?.message ? ': ' + error.cause.message : ''}`);
  process.exitCode = 1;
});
