
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { WaveLayer, SimulationParams, ExportStats } from '../types';

/**
 * CPU Displacement Calculation
 */
function calculateDisplacement(
  x: number, 
  y: number, 
  time: number, 
  params: SimulationParams, 
  layers: WaveLayer[],
  seismographData?: Float32Array
): number {
  
  // --- Speculative: Seismograph Mode ---
  if (params.speculativeMode === 'seismograph' && seismographData) {
      // Map Y (-100 to 100) to index in array (0 to 1023)
      const normY = (y + 100) / 200; 
      const index = Math.floor(Math.min(Math.max(normY, 0), 1) * (seismographData.length - 1));
      const value = seismographData[index]; // 0.0 to 1.0
      return value * params.displacementScale;
  }

  // --- Standard Wave Mode ---
  let sum = 0.0;
  const coordX = x; 
  const coordY = y;
  
  const multiplier = params.amplitudeMultiplier * (params.invert ? -1.0 : 1.0);

  for (let i = 0; i < params.waveCount; i++) {
    const layer = layers[i];
    // Safety check: if waveCount is higher than available layers, skip to prevent crash
    if (!layer) continue;

    const proj = coordX * layer.directionX + coordY * layer.directionY;
    const freq = layer.frequency * (0.5 + params.calmness * 0.5);
    sum += layer.amplitude * multiplier * 
           Math.sin(proj * freq + time * layer.speed + layer.phase);
  }
  
  const count = params.waveCount > 0 ? params.waveCount : 1;
  let rawValue = sum / count;
  
  // Add roughness (CPU approximation)
  if(params.roughness > 0) {
      rawValue += (Math.sin(x*0.5)*Math.cos(y*0.5)) * params.roughness * 0.2; 
  }

  return rawValue * params.displacementScale;
}

/**
 * Analyzes the potential mesh before generation
 */
export const calculateMeshStats = (params: SimulationParams, layers: WaveLayer[], seismographData?: Float32Array): ExportStats => {
    // Approximate volume based on displacement integral (roughly)
    const size = 200; // 200mm x 200mm
    const baseHeight = params.solidBase ? 10 : 0; // 10mm base
    const avgHeight = params.displacementScale * 0.5; // Rough average abs displacement
    
    // Vol = Base + Wave
    const volume = (size * size * baseHeight) + (size * size * avgHeight * 0.5); 
    
    return {
        volume: volume / 1000, // cm3
        dimensions: {
            x: 200,
            y: 200,
            z: params.displacementScale + baseHeight
        },
        vertexCount: 300 * 300 * (params.solidBase ? 1.5 : 1) // Rough est
    };
};

/**
 * Shared Geometry Builder for STL and GLTF
 */
const createWaveGeometry = (
  params: SimulationParams,
  layers: WaveLayer[],
  currentTime: number,
  seismographData?: Float32Array
): THREE.BufferGeometry => {
  const resolution = 200; // 200x200 grid
  const size = 200;
  const halfSize = size / 2;
  const segmentSize = size / resolution;
  
  const geometry = new THREE.BufferGeometry();
  const vertices: number[] = [];
  const indices: number[] = [];

  const addVert = (x: number, y: number, z: number) => vertices.push(x, y, z);

  // 1. Generate Top Surface Grid
  const stride = resolution + 1;
  for (let iy = 0; iy <= resolution; iy++) {
      const y = iy * segmentSize - halfSize;
      for (let ix = 0; ix <= resolution; ix++) {
          const x = ix * segmentSize - halfSize;
          const z = calculateDisplacement(x, y, currentTime, params, layers, seismographData);
          addVert(x, y, z);
      }
  }

  // Indices
  for (let iy = 0; iy < resolution; iy++) {
      for (let ix = 0; ix < resolution; ix++) {
          const a = iy * stride + ix;
          const b = iy * stride + ix + 1;
          const c = (iy + 1) * stride + ix;
          const d = (iy + 1) * stride + ix + 1;
          indices.push(a, b, d);
          indices.push(a, d, c);
      }
  }

  // 2. Solid Base Generation
  if (params.solidBase) {
      const baseLevel = -20;
      const topVertCount = vertices.length / 3;
      
      // Bottom Surface
      for (let iy = 0; iy <= resolution; iy++) {
          const y = iy * segmentSize - halfSize;
          for (let ix = 0; ix <= resolution; ix++) {
              const x = ix * segmentSize - halfSize;
              addVert(x, y, baseLevel);
          }
      }
      
      // Bottom Indices
      const bottomOffset = topVertCount;
      for (let iy = 0; iy < resolution; iy++) {
          for (let ix = 0; ix < resolution; ix++) {
              const a = bottomOffset + iy * stride + ix;
              const b = bottomOffset + iy * stride + ix + 1;
              const c = bottomOffset + (iy + 1) * stride + ix;
              const d = bottomOffset + (iy + 1) * stride + ix + 1;
              indices.push(a, d, b);
              indices.push(a, c, d);
          }
      }

      // Walls
      const sew = (t1: number, t2: number, b1: number, b2: number) => {
          indices.push(t1, b1, b2); 
          indices.push(t1, b2, t2); 
      };

      // South
      for(let ix=0; ix<resolution; ix++) {
          sew(ix, ix + 1, bottomOffset + ix, bottomOffset + ix + 1);
      }
      // North
      const northStart = resolution * stride;
      for(let ix=0; ix<resolution; ix++) {
          sew(northStart + ix, northStart + ix + 1, bottomOffset + northStart + ix, bottomOffset + northStart + ix + 1);
      }
      // West
      for(let iy=0; iy<resolution; iy++) {
          sew(iy * stride, (iy + 1) * stride, bottomOffset + iy * stride, bottomOffset + (iy + 1) * stride);
      }
      // East
      for(let iy=0; iy<resolution; iy++) {
          sew(iy * stride + resolution, (iy + 1) * stride + resolution, bottomOffset + iy * stride + resolution, bottomOffset + (iy + 1) * stride + resolution);
      }
  }

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return geometry;
}

/**
 * Native Binary STL Export
 */
export const exportToSTL = async (
  params: SimulationParams,
  layers: WaveLayer[],
  currentTime: number,
  seismographData?: Float32Array
): Promise<void> => {
  const geometry = createWaveGeometry(params, layers, currentTime, seismographData);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  
  // Create native Binary STL
  const binary = writeBinarySTL(geometry);
  const nameSuffix = params.invert ? '-mould' : '';
  downloadBlob(new Blob([binary], { type: 'application/octet-stream' }), `waveforge-${params.speculativeMode}${nameSuffix}-${Date.now()}.stl`);
  geometry.dispose();
};

/**
 * GLTF/GLB Export
 */
export const exportToGLTF = async (
  params: SimulationParams,
  layers: WaveLayer[],
  currentTime: number,
  seismographData?: Float32Array
): Promise<void> => {
    const geometry = createWaveGeometry(params, layers, currentTime, seismographData);
    
    // Create a mesh with standard material so it looks good in AR viewers
    const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color().setHSL(params.colorHsl[0], params.colorHsl[1], params.colorHsl[2]),
        roughness: 0.4,
        metalness: 0.2
    });
    
    const mesh = new THREE.Mesh(geometry, material);
    // Rotate to sit on ground properly in AR
    mesh.rotation.x = -Math.PI / 2;

    const exporter = new GLTFExporter();
    exporter.parse(
        mesh,
        (gltf) => {
            const blob = new Blob([gltf as ArrayBuffer], { type: 'application/octet-stream' });
            downloadBlob(blob, `waveforge-ar-${Date.now()}.glb`);
        },
        (err) => console.error("GLTF Export error", err),
        { binary: true }
    );
    geometry.dispose();
}

/**
 * Helper to write Binary STL locally without external deps
 */
function writeBinarySTL(geometry: THREE.BufferGeometry): DataView {
    const vertices = geometry.attributes.position.array;
    const indices = geometry.index?.array || [];
    const faces = indices.length / 3;

    const bufferLength = 84 + (50 * faces); // 80 byte header + 4 byte count + 50 bytes per face
    const buffer = new ArrayBuffer(bufferLength);
    const view = new DataView(buffer);

    // Header (skip 80 bytes)
    view.setUint32(80, faces, true); // Face count

    let offset = 84;
    for (let i = 0; i < faces; i++) {
        // Normal (0,0,0 for now, slicers don't care much)
        view.setFloat32(offset, 0, true);
        view.setFloat32(offset + 4, 0, true);
        view.setFloat32(offset + 8, 0, true);
        
        // Vertices
        const i1 = indices[i * 3] * 3;
        const i2 = indices[i * 3 + 1] * 3;
        const i3 = indices[i * 3 + 2] * 3;

        // V1
        view.setFloat32(offset + 12, vertices[i1], true);
        view.setFloat32(offset + 16, vertices[i1 + 1], true);
        view.setFloat32(offset + 20, vertices[i1 + 2], true);
        // V2
        view.setFloat32(offset + 24, vertices[i2], true);
        view.setFloat32(offset + 28, vertices[i2 + 1], true);
        view.setFloat32(offset + 32, vertices[i2 + 2], true);
        // V3
        view.setFloat32(offset + 36, vertices[i3], true);
        view.setFloat32(offset + 40, vertices[i3 + 1], true);
        view.setFloat32(offset + 44, vertices[i3 + 2], true);

        // Attribute count
        view.setUint16(offset + 48, 0, true);

        offset += 50;
    }
    return view;
}

/**
 * CNC Heightmap Export 
 */
export const exportToHeightMap = (
    params: SimulationParams,
    layers: WaveLayer[],
    currentTime: number,
    seismographData?: Float32Array
) => {
    const size = 1024; // 1k Texture
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imgData = ctx.createImageData(size, size);
    const data = imgData.data;

    const minZ = -params.displacementScale;
    const maxZ = params.displacementScale;
    const range = maxZ - minZ;

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const wx = (x / size) * 200 - 100;
            const wy = (y / size) * 200 - 100;
            
            const z = calculateDisplacement(wx, wy, currentTime, params, layers, seismographData);
            
            const norm = (z - minZ) / (range || 1);
            
            const val = Math.floor(Math.min(Math.max(norm, 0), 1) * 255);
            
            const idx = (y * size + x) * 4;
            data[idx] = val;     
            data[idx + 1] = val; 
            data[idx + 2] = val; 
            data[idx + 3] = 255; 
        }
    }
    
    ctx.putImageData(imgData, 0, 0);
    canvas.toBlob((blob) => {
        if(blob) downloadBlob(blob, `waveforge-cnc-${Date.now()}.png`);
    });
};

/**
 * Laser Cut Slices (Waffle Grid)
 */
export const exportToLaserSVG = (
    params: SimulationParams,
    layers: WaveLayer[],
    currentTime: number,
    seismographData?: Float32Array
) => {
    const sliceCount = 8;
    const size = 200;
    const step = size / (sliceCount - 1); 
    
    let svgContent = `<svg width="${size*2}mm" height="${size*2}mm" viewBox="0 0 ${size * 2} ${size * 2}" xmlns="http://www.w3.org/2000/svg">`;
    
    // X Slices
    for(let i=0; i<sliceCount; i++) {
        const y = -size/2 + i * step;
        let d = `M -100 0 `; 
        
        for(let x = -size/2; x <= size/2; x+=2) {
             const z = calculateDisplacement(x, y, currentTime, params, layers, seismographData);
             d += `L ${x} ${-z - 20} `;
        }
        d += `L ${size/2} 0 Z`; 

        const tx = 100; 
        const ty = i * 60 + 50; 
        svgContent += `<g transform="translate(${tx}, ${ty})"><path d="${d}" fill="none" stroke="red" stroke-width="0.5" /><text x="-90" y="10" font-size="5">X-${i}</text></g>`;
    }
    
    svgContent += `</svg>`;
    downloadBlob(new Blob([svgContent], { type: 'image/svg+xml' }), `waveforge-laser-${Date.now()}.svg`);
};

export const exportToPlotterSVG = (
    params: SimulationParams,
    layers: WaveLayer[],
    currentTime: number,
    seismographData?: Float32Array
) => {
    const size = 200;
    let svgContent = `<svg width="200mm" height="200mm" viewBox="-100 -100 200 200" xmlns="http://www.w3.org/2000/svg">`;
    
    const levels = [-20, -10, 0, 10, 20];
    const resolution = 100;
    const step = size / resolution;

    levels.forEach(level => {
        let pathStr = "";
        for(let iy=0; iy<resolution; iy++) {
            const y = iy * step - size/2;
            let penDown = false;
            for(let ix=0; ix<resolution; ix++) {
                const x = ix * step - size/2;
                const z = calculateDisplacement(x, y, currentTime, params, layers, seismographData);
                
                if(Math.abs(z - level) < 0.5) {
                   if(!penDown) { pathStr += `M ${x} ${y} `; penDown=true; }
                   else { pathStr += `L ${x} ${y} `; }
                } else {
                   penDown = false;
                }
            }
        }
        svgContent += `<path d="${pathStr}" fill="none" stroke="black" stroke-width="0.5" />`;
    });

    svgContent += `</svg>`;
    downloadBlob(new Blob([svgContent], { type: 'image/svg+xml' }), `waveforge-plotter-${Date.now()}.svg`);
};


const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
};

// --- URL Compression helpers ---
export const compressParams = (params: SimulationParams, layers: WaveLayer[]): string => {
    const p = [
        Math.round(params.calmness*100),
        Math.round(params.displacementScale),
        params.waveCount,
        Math.round(params.colorHsl[0]*100)
    ];
    // Simplify layers: amp, freq, dir, speed
    const l = layers.slice(0, params.waveCount).map(lay => [
        Math.round(lay.amplitude*100),
        Math.round(lay.frequency*1000),
        Math.round(Math.atan2(lay.directionY, lay.directionX) * 100),
        Math.round(lay.speed*1000)
    ]);
    return JSON.stringify({p, l});
};

export const decompressParams = (str: string): {params: Partial<SimulationParams>, layers: WaveLayer[]} | null => {
    try {
        const data = JSON.parse(str);
        const p = data.p;
        const params: Partial<SimulationParams> = {
            calmness: p[0]/100,
            displacementScale: p[1],
            waveCount: p[2],
            colorHsl: [p[3]/100, 0.8, 0.8]
        };
        const layers: WaveLayer[] = data.l.map((l: number[]) => ({
            amplitude: l[0]/100,
            frequency: l[1]/1000,
            directionX: Math.cos(l[2]/100),
            directionY: Math.sin(l[2]/100),
            speed: l[3]/1000,
            phase: 0 // Reset phase
        }));
        // fill rest
        while(layers.length < 10) layers.push({amplitude:0, frequency:0, directionX:0, directionY:0, speed:0, phase:0});
        
        return { params, layers };
    } catch(e) { return null; }
};

export const generateShareUrl = (params: SimulationParams, layers: WaveLayer[]) => {
    const compressed = compressParams(params, layers);
    const encoded = btoa(compressed);
    return `${window.location.origin}${window.location.pathname}?share=${encoded}`;
};
