/**
 * [INPUT]: 依赖已校验目录与 category-taxonomy 的统一分类。
 * [OUTPUT]: 导出类别树、含尺寸计数的一次遍历 facet、WeakMap 预索引搜索排序和虚拟行分组函数。
 * [POS]: 画廊纯视图算法边界；不请求数据，也不更改原始目录顺序。
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { CatalogAsset } from './catalog';
import type { Locale } from './locale';
import {
  classifyCategory,
  normalizeCategoryPath,
  categorySearchText,
} from './category-taxonomy.ts';

export type CatalogFormat = 'glb' | 'blend';
export type TriangleBand = 'under-5k' | '5k-to-25k' | '25k-plus';
export type CatalogSort = 'id-asc' | 'name-asc' | 'triangles-asc' | 'triangles-desc';

export function isCatalogSort(value: string): value is CatalogSort {
  return (
    value === 'id-asc' ||
    value === 'name-asc' ||
    value === 'triangles-asc' ||
    value === 'triangles-desc'
  );
}

export type CatalogFilters = {
  query: string;
  categoryPath: string | null;
  formats: readonly CatalogFormat[];
  tags: readonly string[];
  triangleBand: TriangleBand | null;
  license?: string | null;
  source?: string | null;
  dimension?: 'under-1m' | '1m-plus' | null;
  withPreview?: boolean;
};

export type CategoryNode = {
  label: string;
  path: string;
  count: number;
  children: CategoryNode[];
};

export type CatalogFacets = {
  categories: CategoryNode[];
  formats: Record<CatalogFormat, number>;
  tags: Array<{ label: string; count: number }>;
  triangleBands: Record<TriangleBand, number>;
  dimensions: { under1m: number; over1m: number };
};

const EMPTY_CATEGORY = 'uncategorized';
const EN_COLLATOR = new Intl.Collator('en');
const ZH_COLLATOR = new Intl.Collator('zh-CN');
const ID_COLLATOR = new Intl.Collator(undefined, { numeric: true });
const LPW_ID_NUMBER = /^LPW-(\d+)$/i;

type IndexedAsset = {
  categoryParts: readonly string[];
  searchBlob: string;
  tagSet: ReadonlySet<string>;
  longestDimension: number | null;
  numericId: number | null;
};

// ---- 按资产对象 WeakMap 缓存分类与检索索引，避免 2000+ 项逐键重算 ----
const assetIndexCache = new WeakMap<CatalogAsset, IndexedAsset>();

function getIndexedAsset(asset: CatalogAsset): IndexedAsset {
  const cached = assetIndexCache.get(asset);
  if (cached) return cached;
  const classified = classifyCategory(asset);
  const categoryParts = classified.path.split('/');
  const searchBlob = normalizedSearchText(
    [
      asset.id,
      asset.name_en,
      asset.name_zh,
      asset.category ?? '',
      categorySearchText(asset),
      ...asset.tags,
    ].join(' '),
  );
  const longestDimension = asset.dimensions_m ? Math.max(...asset.dimensions_m) : null;
  const idMatch = LPW_ID_NUMBER.exec(asset.id);
  const indexed: IndexedAsset = {
    categoryParts,
    searchBlob,
    tagSet: new Set(asset.tags),
    longestDimension,
    numericId: idMatch ? Number(idMatch[1]) : null,
  };
  assetIndexCache.set(asset, indexed);
  return indexed;
}

function compareAssetIds(left: CatalogAsset, right: CatalogAsset): number {
  const leftNum = getIndexedAsset(left).numericId;
  const rightNum = getIndexedAsset(right).numericId;
  if (leftNum !== null && rightNum !== null && leftNum !== rightNum) {
    return leftNum - rightNum;
  }
  return ID_COLLATOR.compare(left.id, right.id);
}

/** 来源别名与稳定ID共用同一分类路径。 */
export function categorySegments(category: string | null): string[] {
  return (normalizeCategoryPath(category) ?? EMPTY_CATEGORY).split('/');
}

export function categoryPathFor(category: string | null): string {
  return categorySegments(category).join('/');
}

export function triangleBandFor(value: number | null): TriangleBand | null {
  if (value === null) return null;
  if (value < 5_000) return 'under-5k';
  if (value < 25_000) return '5k-to-25k';
  return '25k-plus';
}

export function assetHasFormat(asset: CatalogAsset, format: CatalogFormat): boolean {
  return format === 'glb' ? Boolean(asset.glb_url) : Boolean(asset.blend_url);
}

export function buildCategoryTree(assets: readonly CatalogAsset[]): CategoryNode[] {
  type MutableNode = CategoryNode & { childMap: Map<string, MutableNode> };
  const rootMap = new Map<string, MutableNode>();

  for (const asset of assets) {
    let siblingMap = rootMap;
    let currentPath = '';
    for (const label of getIndexedAsset(asset).categoryParts) {
      currentPath = currentPath ? `${currentPath}/${label}` : label;
      let node = siblingMap.get(label);
      if (!node) {
        node = { label, path: currentPath, count: 0, children: [], childMap: new Map() };
        siblingMap.set(label, node);
      }
      node.count += 1;
      siblingMap = node.childMap;
    }
  }

  const sortNodes = (map: Map<string, MutableNode>): CategoryNode[] =>
    [...map.values()]
      .map((node) => ({
        label: node.label,
        path: node.path,
        count: node.count,
        children: sortNodes(node.childMap),
      }))
      .sort((left, right) => left.label.localeCompare(right.label));

  return sortNodes(rootMap);
}

export function buildCatalogFacets(assets: readonly CatalogAsset[]): CatalogFacets {
  const tags = new Map<string, number>();
  const triangleBands: CatalogFacets['triangleBands'] = {
    'under-5k': 0,
    '5k-to-25k': 0,
    '25k-plus': 0,
  };
  const formats: CatalogFacets['formats'] = { glb: 0, blend: 0 };
  const dimensions = { under1m: 0, over1m: 0 };

  for (const asset of assets) {
    for (const tag of asset.tags) {
      const label = tag.trim();
      if (label) tags.set(label, (tags.get(label) ?? 0) + 1);
    }
    if (asset.glb_url) formats.glb += 1;
    if (asset.blend_url) formats.blend += 1;
    const band = triangleBandFor(asset.triangles);
    if (band) triangleBands[band] += 1;
    const longest = getIndexedAsset(asset).longestDimension;
    if (longest !== null) {
      if (longest < 1) dimensions.under1m += 1;
      else dimensions.over1m += 1;
    }
  }

  return {
    categories: buildCategoryTree(assets),
    formats,
    tags: [...tags]
      .map(([label, count]) => ({ label, count }))
      .sort((left, right) => left.label.localeCompare(right.label)),
    triangleBands,
    dimensions,
  };
}

function normalizedSearchText(value: string): string {
  return value.normalize('NFKC').toLowerCase();
}

function matchesCategory(
  actual: readonly string[],
  selectedSegments: readonly string[] | null,
): boolean {
  if (!selectedSegments) return true;
  if (actual.length < selectedSegments.length) return false;
  for (let i = 0; i < selectedSegments.length; i += 1) {
    if (actual[i] !== selectedSegments[i]) return false;
  }
  return true;
}

function displayName(asset: CatalogAsset, locale: Locale): string {
  if (locale === 'zh' && asset.name_zh.trim()) return asset.name_zh;
  return asset.name_en;
}

function compareNullableNumbers(left: number | null, right: number | null): number {
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return left - right;
}

export function filterAndSortAssets(
  assets: readonly CatalogAsset[],
  filters: CatalogFilters,
  sort: CatalogSort,
  locale: Locale,
): CatalogAsset[] {
  const query = normalizedSearchText(filters.query.trim());
  const selectedCategorySegments = filters.categoryPath
    ? (normalizeCategoryPath(filters.categoryPath) ?? filters.categoryPath).split('/')
    : null;
  const selectedTags = filters.tags;
  const selectedFormats = filters.formats;

  const result = assets.filter((asset) => {
    const indexed = getIndexedAsset(asset);
    if (query && !indexed.searchBlob.includes(query)) return false;
    if (!matchesCategory(indexed.categoryParts, selectedCategorySegments)) return false;
    for (let i = 0; i < selectedTags.length; i += 1) {
      if (!indexed.tagSet.has(selectedTags[i])) return false;
    }
    if (selectedFormats.length > 0 && !selectedFormats.some((format) => assetHasFormat(asset, format))) {
      return false;
    }
    if (filters.triangleBand && triangleBandFor(asset.triangles) !== filters.triangleBand) {
      return false;
    }
    if (filters.license && asset.license !== filters.license) return false;
    if (filters.source && asset.source !== filters.source) return false;
    if (filters.withPreview && !asset.preview_url && !asset.glb_url) return false;
    if (filters.dimension) {
      if (indexed.longestDimension === null) return false;
      if (filters.dimension === 'under-1m' ? indexed.longestDimension >= 1 : indexed.longestDimension < 1) {
        return false;
      }
    }
    return true;
  });

  if (sort === 'name-asc') {
    const collator = locale === 'zh' ? ZH_COLLATOR : EN_COLLATOR;
    result.sort(
      (left, right) =>
        collator.compare(displayName(left, locale), displayName(right, locale)) ||
        compareAssetIds(left, right),
    );
  } else if (sort === 'triangles-asc') {
    result.sort(
      (left, right) =>
        compareNullableNumbers(left.triangles, right.triangles) || compareAssetIds(left, right),
    );
  } else if (sort === 'triangles-desc') {
    result.sort(
      (left, right) =>
        (left.triangles === null || right.triangles === null
          ? compareNullableNumbers(left.triangles, right.triangles)
          : right.triangles - left.triangles) || compareAssetIds(left, right),
    );
  } else {
    result.sort(compareAssetIds);
  }

  return result;
}

/** Row grouping lets a single vertical virtualizer preserve responsive CSS columns. */
export function groupIntoRows<T>(items: readonly T[], columns: number): T[][] {
  if (!Number.isSafeInteger(columns) || columns < 1) {
    throw new RangeError('Virtual grid columns must be a positive integer.');
  }
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += columns) {
    rows.push(items.slice(index, index + columns));
  }
  return rows;
}

export function hasCatalogFilters(filters: CatalogFilters): boolean {
  return Boolean(
    filters.query.trim() ||
    filters.categoryPath ||
    filters.formats.length ||
    filters.tags.length ||
    filters.triangleBand ||
    filters.license ||
    filters.source ||
    filters.dimension ||
    filters.withPreview,
  );
}
