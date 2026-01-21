
import React, { useRef, useMemo, useEffect } from 'react';
import { useFrame, extend, ReactThreeFiber } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls, Line } from '@react-three/drei';
import { XR } from '@react-three/xr';
import { WaveLayer, SimulationParams, MAX_WAVES } from '../types';
import { VERTEX_SHADER, FRAGMENT_SHADER, CAUSTICS_SHADER, PRINTERS } from '../constants';
import { visionManager } from '../services/visionService';
import { audioManager } from '../services/audioService';
import { xrStore } from '../utils/xrStore';

// Register standard materials
extend({ ShaderMaterial: THREE.ShaderMaterial });

interface WaveSceneProps {
  params: SimulationParams;
  layers: WaveLayer[];
  timeRef: React.MutableRefObject<number>;
  videoRef: React.RefObject<HTMLVideoElement>;
  isLocked: boolean;
  seismographDataRef: React.MutableRefObject<Float32Array>;
  isRecording: boolean;
}

const WaveMesh: React.FC<WaveSceneProps> = ({ params, layers, timeRef, videoRef, isLocked, seismographDataRef, isRecording }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  
  // Data Texture for Seismograph (1 pixel wide, 1024 pixels high)
  // Each pixel's Red channel holds the volume at that time step
  const dataTexture = useMemo(() => {
      const size = 1024;
      const data = new Float32Array(size); // already filled with 0
      seismographDataRef.current = data; // Share ref with parent
      const texture = new THREE.DataTexture(data, 1, size, THREE.RedFormat, THREE.FloatType);
      texture.needsUpdate = true;
      return texture;
  }, []);

  const physics = useRef({
    headVelocity: 0,
    lastHeadPos: { x: 0, y: 0 },
    timeVelocity: 0,
    currentTimeSpeed: params.timeSpeed,
    smoothedVolume: 0,
    isFirstDetection: true, 
    recordingHead: 0, // Index for seismograph
    expressionMods: { smile: 0, frown: 0, jaw: 0 }
  });

  const uniforms = useMemo(() => ({
    u_time: { value: 0 },
    u_resolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    u_waveCount: { value: params.waveCount },
    u_calmness: { value: params.calmness },
    u_amplitudeMultiplier: { value: params.amplitudeMultiplier },
    u_displacementScale: { value: params.displacementScale },
    u_baseColor: { value: new THREE.Vector3(params.colorHsl[0], params.colorHsl[1], params.colorHsl[2]) },
    u_roughness: { value: params.roughness },
    u_invert: { value: params.invert },
    u_showOverhangs: { value: params.showOverhangs },
    u_isSeismograph: { value: false },
    u_seismographTexture: { value: dataTexture },

    u_amplitudes: { value: new Float32Array(MAX_WAVES) },
    u_frequencies: { value: new Float32Array(MAX_WAVES) },
    u_directions: { value: new Float32Array(MAX_WAVES * 2) },
    u_speeds: { value: new Float32Array(MAX_WAVES) },
    u_phases: { value: new Float32Array(MAX_WAVES) },
  }), [dataTexture]); 

  useFrame((state) => {
    if (!materialRef.current || isLocked) return;
    
    const now = performance.now();
    let effectiveCalmness = params.calmness;
    let effectiveAmplitude = params.amplitudeMultiplier;
    let effectiveSpeed = params.timeSpeed;
    
    // Reset modifiers
    physics.current.expressionMods = { smile: 0, frown: 0, jaw: 0 };

    // --- SENSOR LOGIC ---
    if (params.mode === 'somatic' && videoRef.current && videoRef.current.readyState >= 2 && visionManager.isReady) {
       const result = visionManager.detect(videoRef.current, now);
       
       if (result && result.faceLandmarks.length > 0) {
          const landmarks = result.faceLandmarks[0];
          const nose = landmarks[1]; 
          
          // Head Tracking Initialization & Smoothing
          if (physics.current.isFirstDetection) {
              physics.current.lastHeadPos = { x: nose.x, y: nose.y };
              physics.current.headVelocity = 0;
              physics.current.isFirstDetection = false;
          }

          // Calculate displacement from last frame
          const dx = (nose.x - physics.current.lastHeadPos.x);
          const dy = (nose.y - physics.current.lastHeadPos.y);
          // Scale up coordinate delta for velocity context
          const instantaneousVel = Math.sqrt(dx*dx + dy*dy) * 100;

          // Exponential smoothing (alpha = 0.1)
          physics.current.headVelocity = THREE.MathUtils.lerp(physics.current.headVelocity, instantaneousVel, 0.1);
          
          // CRITICAL: Update last position for next frame
          physics.current.lastHeadPos = { x: nose.x, y: nose.y };

          // Map velocity to calmness (High velocity = Low calmness)
          // Cubic curve makes it less sensitive to small jitters, keeping it "glassy" until deliberate movement
          const targetCalmness = THREE.MathUtils.clamp(1.0 - physics.current.headVelocity * 0.5, 0.0, 1.0);
          effectiveCalmness = Math.pow(targetCalmness, 3);
          
          // Expression Analysis
          const blendshapes = result.faceBlendshapes?.[0]?.categories || [];
          const findScore = (name: string) => blendshapes.find(s => s.categoryName === name)?.score || 0;
          
          const jaw = findScore('jawOpen');
          const smile = (findScore('mouthSmileLeft') + findScore('mouthSmileRight')) / 2;
          const frown = (findScore('browDownLeft') + findScore('browDownRight')) / 2;

          // Update Physics Mods for Loop
          physics.current.expressionMods = { smile, frown, jaw };

          // Map Jaw to Amplitude directly
          effectiveAmplitude = THREE.MathUtils.mapLinear(jaw, 0.0, 0.5, 1.0, 4.0);
       } else {
          // If face is lost, slowly return to calm state
          physics.current.isFirstDetection = true;
       }
    } else if (params.mode === 'audio' && audioManager.isReady) {
        physics.current.isFirstDetection = true;
        const { volume, highFreq } = audioManager.getAnalysis();
        physics.current.smoothedVolume = THREE.MathUtils.lerp(physics.current.smoothedVolume, volume, 0.1);
        effectiveAmplitude = THREE.MathUtils.mapLinear(physics.current.smoothedVolume, 0.0, 0.5, 0.5, 4.0);
        effectiveCalmness = THREE.MathUtils.clamp(THREE.MathUtils.mapLinear(highFreq, 0.0, 0.4, 0.9, 0.1), 0.0, 1.0);
        effectiveSpeed = THREE.MathUtils.mapLinear(physics.current.smoothedVolume, 0.0, 0.5, 0.1, 1.5);
    } else if (params.speculativeMode === 'seismograph' && audioManager.isReady && isRecording) {
        // --- SEISMOGRAPH RECORDING ---
        const { volume } = audioManager.getAnalysis();
        const data = seismographDataRef.current;
        const head = physics.current.recordingHead;
        
        // Write to buffer
        if (head < data.length) {
            data[head] = volume; // 0..1
            physics.current.recordingHead = (head + 1) % data.length; // Loop or clamp? Loop for now
            dataTexture.needsUpdate = true; // Push to GPU
        }
    }

    const dt = state.clock.getDelta(); 
    timeRef.current += effectiveSpeed * dt; 
    
    // Update Uniforms
    const mats = materialRef.current.uniforms;
    mats.u_time.value = timeRef.current;
    mats.u_calmness.value = effectiveCalmness;
    mats.u_waveCount.value = params.waveCount;
    mats.u_displacementScale.value = params.displacementScale;
    mats.u_amplitudeMultiplier.value = effectiveAmplitude;
    mats.u_roughness.value = params.roughness;
    mats.u_invert.value = params.invert;
    mats.u_showOverhangs.value = params.showOverhangs;
    mats.u_isSeismograph.value = params.speculativeMode === 'seismograph';
    mats.u_baseColor.value.set(params.colorHsl[0], params.colorHsl[1], params.colorHsl[2]);

    // Apply modifiers to individual waves
    const { smile, frown } = physics.current.expressionMods;

    for(let i=0; i<MAX_WAVES; i++) {
        if(i < layers.length) {
            mats.u_amplitudes.value[i] = layers[i].amplitude;
            
            // Frown adds high frequency noise (turbulence)
            mats.u_frequencies.value[i] = layers[i].frequency + (frown * 0.05);
            
            mats.u_directions.value[i*2] = layers[i].directionX;
            mats.u_directions.value[i*2+1] = layers[i].directionY;
            
            // Smile increases speed
            mats.u_speeds.value[i] = layers[i].speed + (smile * 0.5);
            
            mats.u_phases.value[i] = layers[i].phase;
        }
    }
  });

  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[200, 200, 300, 300]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
        uniforms={uniforms}
        side={THREE.DoubleSide}
        transparent={true}
        extensions={{ derivatives: true }}
      />
    </mesh>
  );
};

const CausticsFloor: React.FC<{ params: SimulationParams }> = ({ params }) => {
    return params.showCaustics ? (
        <mesh rotation={[-Math.PI/2, 0, 0]} position={[0, -50, 0]}>
            <planeGeometry args={[500, 500]} />
            <shaderMaterial 
                fragmentShader={CAUSTICS_SHADER} 
                vertexShader={`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`}
                uniforms={{ u_time: { value: 0 } }}
                transparent
                opacity={0.5}
            />
        </mesh>
    ) : null;
}

const PrinterBed: React.FC<{ params: SimulationParams }> = ({ params }) => {
    const profile = PRINTERS.find(p => p.name === params.selectedPrinter) || PRINTERS[0];
    
    if(!params.showPrinterBed) return null;

    return (
        <group position={[0, -20, 0]}>
             {/* Wireframe Box of Build Volume */}
             <lineSegments>
                <edgesGeometry args={[new THREE.BoxGeometry(profile.width, profile.height, profile.depth)]} />
                <lineBasicMaterial color="#00ffcc" opacity={0.2} transparent />
             </lineSegments>
        </group>
    );
}

export const WaveScene: React.FC<WaveSceneProps> = (props) => {
  return (
    <XR store={xrStore}>
      <color attach="background" args={['#050505']} />
      <fog attach="fog" args={['#050505', 50, 300]} />
      <WaveMesh {...props} />
      <CausticsFloor params={props.params} />
      <PrinterBed params={props.params} />
      <OrbitControls makeDefault enableDamping maxPolarAngle={Math.PI / 1.5} minDistance={50} maxDistance={400} />
    </XR>
  );
};
