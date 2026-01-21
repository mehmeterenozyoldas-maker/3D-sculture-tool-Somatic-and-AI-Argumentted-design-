
export interface WaveLayer {
  amplitude: number;
  frequency: number;
  directionX: number;
  directionY: number;
  speed: number;
  phase: number;
}

export type ControlMode = 'manual' | 'audio' | 'somatic';
export type SpeculativeMode = 'none' | 'seismograph' | 'memory';

export interface Preset {
  name: string;
  description: string;
  params: Partial<SimulationParams>;
  layers: WaveLayer[];
}

export interface Snapshot {
  id: string;
  name: string;
  timestamp: number;
  params: SimulationParams;
  layers: WaveLayer[];
}

export interface ExportStats {
  volume: number; // cm3 roughly
  dimensions: { x: number, y: number, z: number };
  vertexCount: number;
}

export interface PrinterProfile {
    name: string;
    width: number;
    depth: number;
    height: number;
}

export interface SimulationParams {
  waveCount: number;
  calmness: number;
  amplitudeMultiplier: number;
  displacementScale: number;
  timeSpeed: number;
  colorHsl: [number, number, number]; // Hue, Sat, Light
  mode: ControlMode;
  
  // Visuals
  renderStyle: 'mesh' | 'voxel' | 'wireframe';
  roughness: number; // Vertex noise
  showCaustics: boolean;

  // Fabrication
  showOverhangs: boolean;
  invert: boolean; // For Moulds
  solidBase: boolean; // For STL export
  
  // Digital Twin
  selectedPrinter: string;
  showPrinterBed: boolean;

  // Speculative
  speculativeMode: SpeculativeMode;
}

export interface AppState {
  params: SimulationParams;
  layers: WaveLayer[];
  isThinking: boolean;
  setParams: (params: Partial<SimulationParams>) => void;
  setLayers: (layers: WaveLayer[]) => void;
  randomize: () => void;
}

export const MAX_WAVES = 10;
