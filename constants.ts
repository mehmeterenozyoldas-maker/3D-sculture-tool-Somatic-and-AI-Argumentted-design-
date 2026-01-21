
import { MAX_WAVES, Preset, PrinterProfile } from './types';

// --- SHADER HELPERS ---
const NOISE_GLSL = `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x*34.0)+1.0)*x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2  C = vec2(1.0/6.0, 1.0/3.0) ;
  const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy) );
  vec3 x0 = v - i + dot(i, C.xxx) ;
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min( g.xyz, l.zxy );
  vec3 i2 = max( g.xyz, l.zxy );
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute( permute( permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0 ))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0 ))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0 ));
  float n_ = 0.142857142857;
  vec3  ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_ );
  vec4 x = x_ *ns.x + ns.yyyy;
  vec4 y = y_ *ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4( x.xy, y.xy );
  vec4 b1 = vec4( x.zw, y.zw );
  vec4 s0 = floor(b0)*2.0 + 1.0;
  vec4 s1 = floor(b1)*2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy ;
  vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww ;
  vec3 p0 = vec3(a0.xy,h.x);
  vec3 p1 = vec3(a0.zw,h.y);
  vec3 p2 = vec3(a1.xy,h.z);
  vec3 p3 = vec3(a1.zw,h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3) ) );
}
`;

export const VERTEX_SHADER = `
precision highp float;

uniform float u_time;
uniform int u_waveCount;
uniform float u_calmness;
uniform float u_amplitudeMultiplier;
uniform float u_displacementScale; 
uniform float u_roughness;
uniform bool u_invert; // Fabrication: Mould generation
uniform bool u_isSeismograph; // Speculative: Audio History Mode
uniform sampler2D u_seismographTexture; // Data texture for audio history

// Wave parameters
uniform float u_amplitudes[${MAX_WAVES}];
uniform float u_frequencies[${MAX_WAVES}];
uniform float u_directions[${MAX_WAVES} * 2]; 
uniform float u_speeds[${MAX_WAVES}];
uniform float u_phases[${MAX_WAVES}];

varying float v_fieldValue;
varying vec2 v_uv;
varying vec3 v_viewPosition;
varying vec3 v_objectNormal; // Analytic normal for overhang check

${NOISE_GLSL}

// Returns (Height, dH/dx, dH/dy)
vec3 calculateWave(vec2 uv, float t) {
  
  if (u_isSeismograph) {
    // SEISMOGRAPH MODE:
    // Read directly from texture. 
    // uv.y maps to time (texture V coordinate).
    // Texture contains normalized volume (0..1) in Red channel.
    
    // Invert UV.y because texture usually fills bottom-up, but we want time start at top or bottom?
    // Let's assume standard UV.
    float data = texture2D(u_seismographTexture, vec2(0.5, uv.y)).r;
    float h = data; // Already normalized
    
    // Analytic derivative estimation for lighting (finite difference)
    float delta = 0.01;
    float h_dy = texture2D(u_seismographTexture, vec2(0.5, uv.y + delta)).r;
    float dy = (h_dy - h) / delta;
    
    return vec3(h, 0.0, dy);
  }

  // STANDARD MODE
  float h = 0.0;
  float dx = 0.0;
  float dy = 0.0;
  
  vec2 coord = (uv - 0.5) * 200.0; 

  float multiplier = u_amplitudeMultiplier * (u_invert ? -1.0 : 1.0);

  for(int i = 0; i < ${MAX_WAVES}; i++) {
    if (i >= u_waveCount) break; 
    
    vec2 dir = vec2(u_directions[i * 2], u_directions[i * 2 + 1]);
    float proj = dot(coord, dir); 
    
    float freq = u_frequencies[i] * (0.5 + u_calmness * 0.5); 
    float phase = t * u_speeds[i] + u_phases[i];
    float amp = u_amplitudes[i] * multiplier;

    // Height
    h += amp * sin(proj * freq + phase);

    // Derivative (Chain rule: d/dx sin(kx) = k * cos(kx))
    float cosVal = cos(proj * freq + phase);
    dx += amp * freq * dir.x * cosVal;
    dy += amp * freq * dir.y * cosVal;
  }
  
  float count = float(u_waveCount > 0 ? u_waveCount : 1);
  return vec3(h / count, dx / count, dy / count);
}

void main() {
  v_uv = uv;
  
  // 1. Calculate base wave with analytical derivatives
  vec3 wave = calculateWave(uv, u_time);
  float v = wave.x;
  
  // 2. Add Noise (Roughness)
  float noiseVal = 0.0;
  if (u_roughness > 0.01 && !u_isSeismograph) {
      noiseVal = snoise(vec3(uv * 10.0, u_time * 0.1)) * u_roughness * 0.2;
      v += noiseVal;
  }
  
  v_fieldValue = v;

  // 3. Displace
  vec3 newPosition = position;
  newPosition.z += v * u_displacementScale;

  // 4. Calculate Analytic Normal for Overhangs (Object Space)
  // Surface vector S(x,y) = (x, y, H(x,y))
  // Tangent X = (1, 0, dH/dx)
  // Tangent Y = (0, 1, dH/dy)
  // Normal = Cross(Tx, Ty) = (-dH/dx, -dH/dy, 1)
  // We need to scale derivatives by displacementScale
  float scale = u_displacementScale;
  vec3 objNormal = normalize(vec3(-wave.y * scale, -wave.z * scale, 1.0));
  v_objectNormal = objNormal;

  vec4 mvPosition = modelViewMatrix * vec4(newPosition, 1.0);
  v_viewPosition = -mvPosition.xyz;

  gl_Position = projectionMatrix * mvPosition;
}
`;

export const FRAGMENT_SHADER = `
precision highp float;

varying float v_fieldValue;
varying vec2 v_uv;
varying vec3 v_viewPosition;
varying vec3 v_objectNormal;

uniform float u_time;
uniform float u_calmness;
uniform vec3 u_baseColor;
uniform bool u_showOverhangs; // Fabrication: Heatmap

vec3 hsb2rgb(vec3 c) {
    vec3 rgb = clamp(abs(mod(c.x*6.0+vec3(0.0,4.0,2.0), 6.0)-3.0)-1.0, 0.0, 1.0);
    rgb = rgb*rgb*(3.0-2.0*rgb);
    return c.z * mix(vec3(1.0), rgb, c.y);
}

void main() {
  float v = v_fieldValue;
  
  // Visual Normals (View Space) for lighting
  vec3 fdx = dFdx(v_viewPosition);
  vec3 fdy = dFdy(v_viewPosition);
  vec3 normal = normalize(cross(fdx, fdy));

  // Lighting
  vec3 viewDir = normalize(v_viewPosition);
  vec3 lightDir = normalize(vec3(-1.0, 1.0, 1.0)); 
  vec3 halfVector = normalize(lightDir + viewDir);

  float NdotL = dot(normal, lightDir);
  float diffuse = max(0.0, NdotL);

  float NdotH = dot(normal, halfVector);
  float specular = pow(max(0.0, NdotH), 64.0);

  float rim = 1.0 - max(dot(viewDir, normal), 0.0);
  rim = pow(rim, 3.0); 

  // Base Color
  float hueShift = mod(v * 0.15 + u_time * 0.01, 1.0); 
  vec3 baseHSB = u_baseColor; 
  baseHSB.x = mod(baseHSB.x + hueShift * 0.1, 1.0);
  vec3 color = hsb2rgb(baseHSB); 

  vec3 finalColor = color * (0.3 + 0.6 * diffuse);
  finalColor += vec3(0.8) * specular; 
  finalColor += color * rim * 0.5;

  // Grid
  float lineThreshold = mix(0.05, 0.2, u_calmness);
  float line = smoothstep(lineThreshold - 0.01, lineThreshold, abs(v));
  finalColor = mix(finalColor, finalColor * 0.5, 1.0 - line);

  // --- FABRICATION: OVERHANG HEATMAP ---
  if (u_showOverhangs) {
      // Check angle of object space normal against Up (0,0,1)
      // Dot product = cos(theta). 45 degrees => cos(45) = 0.707
      float upDot = dot(normalize(v_objectNormal), vec3(0.0, 0.0, 1.0));
      
      // If dot < 0.707, angle > 45 degrees
      if (upDot < 0.707 && upDot > -0.707) { // Check both sides just in case
          float intensity = smoothstep(0.707, 0.5, upDot); // Blend into red
          finalColor = mix(finalColor, vec3(1.0, 0.0, 0.0), 0.8 * intensity);
      }
  }

  gl_FragColor = vec4(finalColor, 1.0);
}
`;

export const VOXEL_VERTEX_SHADER = `
precision highp float;
// Instanced Rendering Shader for Voxels
// ... (Placeholder for Voxel Mode, using simple instancing in R3F usually easier but shader is faster)
// We will use standard R3F Instances for Voxels to keep code simple, 
// so this shader file is kept for the primary Mesh mode.
`;

export const CAUSTICS_SHADER = `
// Simple fake caustics
precision highp float;
varying vec2 vUv;
uniform float u_time;
void main() {
    vec2 uv = vUv * 20.0;
    float t = u_time * 0.5;
    float val = sin(uv.x + t) + sin(uv.y + t) + sin(uv.x + uv.y + t);
    vec3 color = vec3(0.8, 0.9, 1.0) * (0.5 + 0.5 * val);
    gl_FragColor = vec4(color * 0.1, 1.0);
}
`;

export const INITIAL_PARAMS = {
  waveCount: 5,
  calmness: 0.5,
  amplitudeMultiplier: 1.0,
  displacementScale: 30.0,
  timeSpeed: 0.2,
  colorHsl: [0.55, 0.8, 0.8] as [number, number, number],
  mode: 'manual',
  
  renderStyle: 'mesh' as const,
  roughness: 0.0,
  showCaustics: false,

  showOverhangs: false,
  invert: false,
  solidBase: true,
  
  selectedPrinter: 'Ender 3 V2',
  showPrinterBed: false,

  speculativeMode: 'none' as const,
};

export const RECIPES: Preset[] = [
  {
    name: "Liquid Metal",
    description: "Smooth, high-amplitude chrome waves.",
    params: { calmness: 0.8, displacementScale: 45, roughness: 0.0, colorHsl: [0.6, 0.0, 0.9] },
    layers: Array(MAX_WAVES).fill(0).map((_, i) => ({ amplitude: i===0?1.0:0.2, frequency: 0.01, directionX: 1, directionY: 0, speed: 0.1, phase: 0 }))
  },
  {
    name: "Sand Dunes",
    description: "Sharp ridges with wind-blown noise.",
    params: { calmness: 0.3, displacementScale: 25, roughness: 0.4, colorHsl: [0.08, 0.6, 0.6] },
    layers: [] // Filled dynamically or predefined
  },
  {
    name: "Glitch Artifacts",
    description: "High frequency interference patterns.",
    params: { calmness: 0.1, displacementScale: 15, roughness: 0.0, colorHsl: [0.3, 0.9, 0.5] },
    layers: []
  }
];

export const PRINTERS: PrinterProfile[] = [
    { name: 'Ender 3 V2', width: 220, depth: 220, height: 250 },
    { name: 'Prusa MK3S+', width: 250, depth: 210, height: 210 },
    { name: 'Bambu Lab X1C', width: 256, depth: 256, height: 256 },
    { name: 'Formlabs Form 3', width: 145, depth: 145, height: 185 },
];

export const TOOLTIPS: Record<string, string> = {
  calmness: "Smooths out high-frequency ripples. 1.0 is glass-like, 0.0 is chaotic.",
  displacementScale: "Physical height of the peaks in Z-axis (mm).",
  roughness: "Adds micro-surface noise to simulate stone or 3D print layers.",
  solidBase: "Generates walls and a flat bottom for easier 3D printing.",
  invert: "Flips the geometry to create a negative mould.",
  speculativeSeismograph: "Records audio intensity over time (Y-Axis) to sculpt a physical history of a conversation.",
  speculativeMemory: "Uses AI Vision to analyze a photo's sentiment and generate a matching wave pattern.",
};
