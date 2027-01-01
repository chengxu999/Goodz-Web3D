import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Scene } from "@babylonjs/core/scene";
import type { Plate } from "./catalog";

const vertexSource = `
precision highp float;
attribute vec3 position, normal;
attribute vec2 uv;
uniform mat4 world, worldViewProjection;
varying vec3 local, point, side;
varying vec2 edge, cut;
void main() {
  cut = normal.xy;
  local = position;
  point = (world * vec4(position, 1.)).xyz;
  side = mat3(world) * normal;
  edge = uv;
  gl_Position = worldViewProjection * vec4(position, 1.);
}`;

// In stand coordinates all plates are parallel. Intersect the light ray with
// each other print plane, using the alpha mip chain to soften distant shadows.
export function acrylicMaterial(scene: Scene, plates: Plate[], textures: Texture[], receiver: number, lift = 0) {
  const table = receiver === -1;
  const base = receiver === plates.length;
  const plate = !table && !base;
  const maps = plates.map((_, i) => `ink${i}`);
  const fragmentSource = `
precision highp float;
varying vec3 local, point, side;
varying vec2 edge, cut;
uniform vec3 eye, light, lean;
uniform mat4 world, toRoom, toStand;
uniform vec4 lamp;
uniform float mirror;
uniform vec2 contact;
uniform vec2 baseSize;
uniform vec4 rect[4], depth;
uniform sampler2D baseInk;
${maps.map(map => `uniform sampler2D ${map};`).join("\n")}

vec2 imageUV(vec2 p, int i) {
  return p * rect[i].xy + rect[i].zw;
}
bool inside(vec2 p) {
  return all(greaterThanEqual(p, vec2(0.))) && all(lessThanEqual(p, vec2(1.)));
}
float coverage(vec3 p, int i, sampler2D ink, float softness) {
  if (abs(light.z) < .02) return 0.;
  float distanceToPrint = (depth[i] - p.z) / light.z;
  // Sample before clipping so adjacent fragments agree on the mip level.
  vec2 uv = imageUV(p.xy + distanceToPrint * light.xy, i);
  float blur = min(log2(1. + max(0., distanceToPrint) * .018), softness);
  float alpha = texture2D(ink, uv, blur).a;
  return distanceToPrint > 0. && inside(uv) ? alpha : 0.;
}
float pane(vec2 q, vec2 b, float s) {
  q = smoothstep(vec2(-s), vec2(s), abs(q) - b);
  return (1. - q.x) * (1. - q.y);
}
// Reflections are described in degrees around the table.
float room(vec2 d) {
  vec2 w = vec2(d.x - 40. + d.y * .34, d.y - 7.);
  float s = .34 + .03 * abs(w.y), a = 0.;
  for (int i = 0; i < 2; i++) for (int j = 0; j < 3; j++) {
    a += pane(w - vec2(float(i) * 4.7 - 2.35, float(j) * 4.7 - 4.7), vec2(2.02), s);
  }
  a *= mix(.55, 1., smoothstep(-8., 8., w.y));
  a += .7 * pane(vec2(d.x + 20. + d.y * .34, d.y - 6.), vec2(.8, 11.), .5);
  a += .7 * pane(vec2(d.x + 72. + d.y * .34, d.y - 7.), vec2(2.2, 8.), .7);
  return a + .55 * pane(vec2(d.x - 104. + d.y * .34, d.y - 7.), vec2(2.4, 9.), .8);
}
vec3 spot(vec2 p, vec2 n, vec2 t, vec2 center, float width) {
  vec2 d = normalize(center - p);
  return exp((vec3(dot(n - t, d), dot(n, d), dot(n + t, d)) - 1.) / width);
}
vec3 glint(vec2 p) {
  vec2 n = normalize(cut + 1e-5), t = vec2(-n.y, n.x) * .07;
  return spot(p, n, t, lamp.xy, .045) + .6 * spot(p, n, t, lamp.zw, .035);
}
void main() {
${table ? `
  vec3 p = (toStand * vec4(local, 1.)).xyz;
  float shade = 0.;
  ${maps.map((map, i) => `shade = max(shade, coverage(p, ${i}, ${map}, 5.));`).join("\n")}
  float gap = (local.x - contact.x) * (local.x - contact.x) / (2. * contact.y);
  vec2 z = local.z + vec2(-180., 180.);
  vec2 touch = exp(-gap / 7. - z * z / 900.);
  vec2 soft = exp(-gap / 46. - z * z / 9025.);
  float fade = 1. - smoothstep(500., 1500., length(local.xz * vec2(1., .9)));
  float alpha = (.17 * shade + .16 * (soft.x + soft.y)) * fade + .34 * (touch.x + touch.y);
  gl_FragColor = vec4(vec3(.30, .36, .50), clamp(alpha, 0., .62));
` : `
  vec3 v = normalize(eye - point);
  if (edge.y > .2 && edge.y < .8) {
    float lit = .5 + .5 * dot(normalize(side.xy), normalize(vec2(-.5, .86)));
    vec3 rimColor = mix(vec3(.50, .64, .76), vec3(.97, .99, 1.), smoothstep(.25, .8, lit));
    vec3 g = glint(local.xy);
    float k = min(1., max(g.x, max(g.y, g.z)));
    rimColor = mix(rimColor, min(vec3(1.), .74 + .5 * g), k);
    float opacity = mix(.82 * (1. - smoothstep(.55, 1., edge.x)), 1., k * (1. - smoothstep(.75, 1.05, edge.x)));
    gl_FragColor = vec4(rimColor, opacity);
    return;
  }
  if (edge.y > .5) {
    vec3 n = normalize(side);
    vec3 r = reflect(-v, n);
    float lip = smoothstep(.33, .47, abs(edge.x - .5));
    float flash = pow(abs(dot(r, normalize(vec3(-.55, .72, -.4)))), 8.);
    float gleam = .5 + .5 * sin(6. * r.y + 3. * r.x + .003 * point.y);
    float band = smoothstep(.32, .89, gleam + flash);
    vec3 glass = mix(vec3(.16, .35, .48), vec3(.78, .92, 1.), band);
    float line = smoothstep(.38, .45, abs(edge.x - .5));
    float streak = exp(-95. * pow(abs(edge.x - .23), 2.)) * band;
    glass = mix(glass, vec3(.97, .995, 1.), streak);
    glass = mix(glass, vec3(1.), line * (.52 + .48 * band));
    float opacity = .29 + .14 * band + lip * (.29 + .25 * band) + .36 * streak;
    ${plate ? `
    vec3 g = glint(local.xy);
    float k = min(1., max(g.x, max(g.y, g.z)));
    glass = mix(glass, min(vec3(1.), .72 + .5 * g), k * (.72 + .28 * lip));
    opacity = clamp(opacity + k * (.34 + .4 * lip), 0., 1.);` : ""}
    gl_FragColor = vec4(glass, opacity);
    return;
  }
  ${lift ? `
  vec3 p = local + vec3(0., ${lift.toFixed(1)}, 0.);
  vec4 ink = vec4(0.);
  ` : base ? `
  vec3 p = local;
  vec4 ink = texture2D(baseInk, local.xz / baseSize + .5);
  ` : `
  vec3 p = local + vec3(0., 0., depth[${receiver}]);
  vec2 uv = imageUV(p.xy, ${receiver});
  vec4 ink = texture2D(ink${receiver}, uv);
  if (!inside(uv)) ink = vec4(0.);
  `}
  float shade = 0.;
  ${maps.map((map, i) => i === receiver ? "" : `shade = max(shade, coverage(p, ${i}, ${map}, 3.5));`).join("\n")}
  float diffuse = .98 + .035 * abs(light.z);
  vec3 printColor = ink.rgb * diffuse * (1. - .21 * shade);
  float film = ${base ? ".21" : ".055"} + .14 * shade;
  vec3 tint = mix(vec3(.84, .94, 1.), vec3(.34, .42, .55), shade);
  float alpha = ink.a + film * (1. - ink.a);
  vec3 under = ink.a * printColor + (1. - ink.a) * film * tint;
  ${plate ? `
  vec2 q = local.xy - vec2(0., 900.);
  vec2 slope = lean.xy + q * vec2(.000052, .000044)
    + vec2(.0046 * sin(q.y * .0031 + q.x * .0012 + lean.z), .0040 * sin(q.x * .0037 - q.y * .0014 + lean.z * 1.7));
  vec3 n = normalize(mat3(world) * vec3(slope, -1.));
  vec3 r = mat3(toRoom) * reflect(-v, n);
  float fr = pow(1. - abs(dot(normalize(mat3(world) * vec3(0., 0., 1.)), v)), 4.);
  float up = asin(clamp(r.y, -1., 1.)) * 57.2958 + 9.;
  float g = mirror * (room(vec2(atan(r.x, -r.z) * 57.2958, up)) + .10 * smoothstep(-6., 24., up)) + .34 * fr;
  under = mix(under, mix(vec3(.84, .935, 1.), vec3(1.), fr), g);
  alpha = g + alpha * (1. - g);` : ""}
  gl_FragColor = vec4(under / alpha, alpha);
`}
}`;
  const material = new ShaderMaterial("cut-acrylic", scene, { vertexSource, fragmentSource }, {
    attributes: ["position", "normal", "uv"],
    uniforms: ["world", "worldViewProjection", "eye", "light", "baseSize", "rect", "depth",
      "toStand", "contact", "lean", "lamp", "mirror", "toRoom"],
    samplers: base && !lift ? [...maps, "baseInk"] : maps,
    needAlphaBlending: true
  });
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  const rect = new Array(16).fill(0);
  const depth = new Array(4).fill(0);
  plates.forEach(({ size: [w, h], scale, centerX, ground, z }, i) => {
    material.setTexture(maps[i], textures[i]);
    rect.splice(i * 4, 4, 1 / (w * scale), -1 / (h * scale), centerX / w, ground / h);
    depth[i] = -z;
  });
  if (base && !lift) material.setTexture("baseInk", textures[plates.length]);
  material.setArray4("rect", rect);
  material.setArray4("depth", depth);
  return material;
}
