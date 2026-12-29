// [sampler, array layer, optional channel for a red-only source].
// Main image first (sets the size), then full layers before their spare alpha is reused.
// Normal maps keep all four channels: Unity unpack multiplies red by alpha.
export const FACE_LAYERS = [
  ["mainTex", 0],
  ["normalMap", 1],
  ["laserNormalMap", 2],
  ["laserRampTex", 3],
  ["lightRampTex", 4],
  ["refPatternNormalTex", 5],
  ["laserMaskTex", 0, 3],
  ["glossOilMaskTex", 3, 3],
  ["hotStampingMaskTex", 4, 3],
  ["glossOilDistortTex", 6, 0],
  ["laserDistortTex", 6, 1],
  ["hotStampingDistortTex", 6, 2],
  ["refPatternMaskTex", 6, 3]
] as const;

export const FACE_DEPTH = 7;

export function packFaceSource(
  packed: Uint8Array,
  layerBytes: number,
  [name, layer, channel]: typeof FACE_LAYERS[number],
  pixels: Uint8Array | null
) {
  const start = layer * layerBytes;
  if (channel !== undefined) {
    for (let i = 0; i < layerBytes; i += 4) packed[start + i + channel] = pixels ? pixels[i] : 255;
  } else if (pixels) {
    packed.set(pixels, start);
  } else {
    packed.fill(255, start, start + layerBytes);
    if (name === "normalMap" || name === "laserNormalMap" || name === "refPatternNormalTex") {
      for (let i = start; i < start + layerBytes; i += 4) packed[i] = packed[i + 1] = 128;
    }
  }
}
