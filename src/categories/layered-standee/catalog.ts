import { assetUrl } from "../assetUrl";
import type { CatalogCategory, CatalogItemBase } from "../types";
import layout from "./layout.json";
import rocker from "./rocker.json";

export type Plate = (typeof layout.plates)[number];
export type FlatStandee = typeof layout & { baseType?: "flat"; baseUrl: string };
export type LayeredStandeeItem = CatalogItemBase & (FlatStandee | (typeof rocker & { baseType: "rocker" }));
export type LayeredStandeeCategory = CatalogCategory<LayeredStandeeItem, null> & {
  id: "layered_standee";
};

export const LAYERED_STANDEE_CATEGORY: LayeredStandeeCategory = {
  id: "layered_standee",
  name: "多层立牌",
  sharedAssets: null,
  items: [{
    id: "demo-starry-sky",
    name: "星空漫游",
    code: "LAYERED-01",
    thumbnailUrl: assetUrl("assets/demo/layered-standee/back.webp"),
    baseUrl: assetUrl("assets/demo/layered-standee/base.webp"),
    ...layout,
    plates: layout.plates.map(plate => ({ ...plate, image: assetUrl(`assets/demo/${plate.image}`) }))
  }, {
    id: "demo-rocker",
    name: "星空摇椅",
    code: "LAYERED-02",
    thumbnailUrl: assetUrl("assets/demo/layered-standee/rocker-back.webp"),
    baseType: "rocker",
    ...rocker,
    plates: rocker.plates.map(plate => ({ ...plate, image: assetUrl(`assets/demo/${plate.image}`) }))
  }]
};

export class LayeredStandeeError extends Error {
  constructor(message: string, readonly zh: string, readonly ja: string) {
    super(message);
    this.name = "LayeredStandeeError";
  }
}

function checkCount(count: number, baseType?: "flat" | "rocker") {
  if (baseType === "rocker" && count !== 3) {
    throw new LayeredStandeeError(
      `The rocker requires exactly 3 plates, received ${count}.`,
      `摇椅底需要正好 3 块板，当前有 ${count} 块。`,
      `揺れる台座にはパーツが3枚必要です。現在は${count}枚です。`
    );
  }
  if (count < 2 || count > 4) {
    throw new LayeredStandeeError(
      `Layered acrylic stand requires 2 to 4 plates, received ${count}.`,
      `多层立牌需要 2 至 4 块板，当前有 ${count} 块。`,
      `パーツの画像を2〜4枚指定してください。現在は${count}枚です。`
    );
  }
}

export function orderedPlates(plates: Plate[], baseType?: "flat" | "rocker") {
  checkCount(plates.length, baseType);
  return [...plates].sort((a, b) => a.z - b.z);
}

export function artworkError(index?: number) {
  const label = index === undefined ? "the base" : `plate ${index + 1}`;
  const zh = index === undefined ? "底座" : `第 ${index + 1} 块板`;
  const ja = index === undefined ? "台座" : `${index + 1}枚目のパーツ`;
  return new LayeredStandeeError(
    `Cannot load artwork. Check the image URL for ${label}.`,
    `无法加载${zh}图片，请检查图片网址。`,
    `${ja}の画像を読み込めません。画像の URL を確認してください。`
  );
}

function artworkUrl(url: string, index?: number) {
  if (typeof url !== "string" || !url.trim()) throw artworkError(index);
  return url.trim();
}

export function layeredArtwork(base: string, images?: string[] | null, baseType?: "flat" | "rocker") {
  const urls = Array.isArray(images) ? images : [];
  checkCount(urls.length, baseType);
  if (baseType === "rocker") {
    const plates = rocker.plates.map((plate, i) => ({ ...plate, image: artworkUrl(urls[i], i) }));
    return { ...rocker, baseType, plates };
  }
  const [back, middle, front] = layout.plates;
  const last = urls.length - 1;
  const plates = urls.map((url, i) => ({
    ...(i === 0 ? back : i === last ? front : middle),
    id: `plate-${i + 1}`,
    image: artworkUrl(url, i),
    z: back.z + (front.z - back.z) * i / last
  }));
  return { ...layout, baseUrl: artworkUrl(base), plates };
}
