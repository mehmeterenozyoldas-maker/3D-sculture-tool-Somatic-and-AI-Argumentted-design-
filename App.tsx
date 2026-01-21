
import React, { useState, useRef, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { WaveScene } from './components/WaveScene';
import { ControlPanel } from './components/ControlPanel';
import { SimulationParams, WaveLayer, MAX_WAVES, Snapshot } from './types';
import { INITIAL_PARAMS } from './constants';
import { generateWaveParams, generateWaveFromImage } from './services/geminiService';
import { visionManager } from './services/visionService';
import { audioManager } from './services/audioService';
import { decompressParams } from './utils/exportUtils';

export default function App() {
  const [params, setParams] = useState<SimulationParams>({ ...INITIAL_PARAMS, mode: 'manual' });
  
  // Lazy initialization of layers to ensure non-empty state on first render
  const [layers, setLayers] = useState<WaveLayer[]>(() => {
    const initialLayers: WaveLayer[] = [];
    for(let i = 0; i < MAX_WAVES; i++) {
        initialLayers.push({
            amplitude: Math.random() * 1.5,
            frequency: Math.random() * 0.03 + 0.005,
            directionX: Math.cos(Math.random() * Math.PI * 2),
            directionY: Math.sin(Math.random() * Math.PI * 2),
            speed: (Math.random() - 0.5) * 0.05,
            phase: Math.random() * Math.PI * 2
        });
    }
    return initialLayers;
  });
  
  // History State
  const [history, setHistory] = useState<{past: {params: SimulationParams, layers: WaveLayer[]}[], future: {params: SimulationParams, layers: WaveLayer[]}[]}>({ past: [], future: [] });
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);

  const [isThinking, setIsThinking] = useState(false);
  const [aiReasoning, setAiReasoning] = useState<string | null>(null);
  const [showWebcam, setShowWebcam] = useState(false);
  
  const [isLocked, setIsLocked] = useState(false);
  
  // Speculative Audio
  const [isRecording, setIsRecording] = useState(false);
  
  const timeRef = useRef(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const seismographDataRef = useRef<Float32Array>(new Float32Array(1024));

  useEffect(() => {
    // Deep Link Restore
    const urlParams = new URLSearchParams(window.location.search);
    const shareData = urlParams.get('share');
    if (shareData) {
        try {
            // First try decompressed
            const decoded = decompressParams(atob(shareData));
            if (decoded) {
                 setParams(p => ({ ...p, ...decoded.params }));
                 setLayers(decoded.layers);
                 window.history.replaceState({}, document.title, window.location.pathname);
                 return;
            }

            // Fallback for legacy JSON
            const legacy = JSON.parse(atob(shareData));
            if (legacy.params && legacy.layers) {
                setParams(legacy.params);
                setLayers(legacy.layers);
                window.history.replaceState({}, document.title, window.location.pathname);
            }
        } catch(e) { console.error("Invalid share link"); }
    }
  }, []);

  useEffect(() => {
      if (params.mode === 'somatic') {
          visionManager.init().then(() => {
              if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
                  navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } })
                      .then(stream => {
                          if (videoRef.current) {
                              videoRef.current.srcObject = stream;
                              videoRef.current.play();
                              setShowWebcam(true);
                          }
                      })
                      .catch(err => {
                          console.error("Camera denied", err);
                          setParams(p => ({ ...p, mode: 'manual' }));
                      });
              }
          });
      }
      if (params.mode === 'audio' || params.speculativeMode === 'seismograph') {
          audioManager.init().catch(err => console.warn("Audio denied"));
      }
  }, [params.mode, params.speculativeMode]);

  // --- History Management ---
  const addToHistory = () => {
      setHistory(prev => ({
          past: [...prev.past, { params: { ...params }, layers: [...layers] }],
          future: [] 
      }));
  };

  const undo = () => {
      if (history.past.length === 0) return;
      const previous = history.past[history.past.length - 1];
      const newPast = history.past.slice(0, -1);

      setHistory({
          past: newPast,
          future: [{ params: { ...params }, layers: [...layers] }, ...history.future]
      });
      setParams(previous.params);
      setLayers(previous.layers);
  };

  const redo = () => {
      if (history.future.length === 0) return;
      const next = history.future[0];
      const newFuture = history.future.slice(1);

      setHistory({
          past: [...history.past, { params: { ...params }, layers: [...layers] }],
          future: newFuture
      });
      setParams(next.params);
      setLayers(next.layers);
  };

  const saveSnapshot = () => {
      const name = prompt("Name this snapshot:", `Wave ${snapshots.length + 1}`);
      if (!name) return;
      
      const newSnap: Snapshot = {
          id: Date.now().toString(),
          name,
          timestamp: Date.now(),
          params: { ...params },
          layers: [ ...layers ]
      };
      setSnapshots(prev => [...prev, newSnap]);
  };

  const loadSnapshot = (snap: Snapshot) => {
      addToHistory();
      setParams(snap.params);
      setLayers(snap.layers);
  };

  const handleParamChange = (newParams: Partial<SimulationParams>) => {
    setParams(prev => ({ ...prev, ...newParams }));
  };

  const handleAiGeneration = async (prompt: string) => {
    addToHistory();
    setIsThinking(true);
    setAiReasoning(null);
    try {
      const result = await generateWaveParams(prompt);
      setParams(prev => ({ ...prev, ...result.params }));
      setLayers(result.layers);
      setAiReasoning(result.reasoning);
    } catch (e) {
      alert("Failed to generate.");
    } finally {
      setIsThinking(false);
    }
  };

  const handleImageAiGeneration = async (base64: string) => {
    addToHistory();
    setIsThinking(true);
    setAiReasoning(null);
    try {
        const result = await generateWaveFromImage(base64);
        setParams(prev => ({ ...prev, ...result.params }));
        setLayers(result.layers);
        setAiReasoning(result.reasoning);
    } catch (e) {
        alert("Failed to analyze image.");
    } finally {
        setIsThinking(false);
    }
  };

  const handleToggleRecording = () => {
      if (!isRecording) {
          // Reset buffer
          seismographDataRef.current.fill(0);
          setIsRecording(true);
      } else {
          setIsRecording(false);
      }
  };

  const handleQRScan = (url: string) => {
      try {
          const urlObj = new URL(url);
          const shareData = urlObj.searchParams.get('share');
          if (shareData) {
              const decoded = decompressParams(atob(shareData));
              if (decoded) {
                  addToHistory();
                  setParams(p => ({ ...p, ...decoded.params }));
                  setLayers(decoded.layers);
                  alert("Design loaded from QR Code!");
              } else {
                  throw new Error("Invalid data");
              }
          }
      } catch (e) {
          alert("Invalid or incompatible QR Code.");
      }
  };

  return (
    <div className="relative w-full h-screen bg-[#050505] overflow-hidden">
      <video 
          ref={videoRef} 
          className={`absolute bottom-4 left-4 w-48 rounded-none border border-cyan-400/50 z-40 transform -scale-x-100 transition-opacity duration-500 ${showWebcam && params.mode === 'somatic' ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
          playsInline muted autoPlay
      />

      <Canvas camera={{ position: [0, 100, 160], fov: 45 }}>
        <WaveScene 
          params={params} 
          layers={layers}
          timeRef={timeRef}
          videoRef={videoRef}
          isLocked={isLocked}
          seismographDataRef={seismographDataRef}
          isRecording={isRecording}
        />
      </Canvas>

      <ControlPanel 
        params={params} 
        layers={layers}
        setParams={handleParamChange}
        setLayers={setLayers}
        onApplyAi={handleAiGeneration}
        onApplyImageAi={handleImageAiGeneration}
        isThinking={isThinking}
        reasoning={aiReasoning}
        onToggleWebcam={setShowWebcam}
        webcamActive={showWebcam}
        timeRef={timeRef}
        seismographDataRef={seismographDataRef}
        // History Props
        onUndo={undo}
        onRedo={redo}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        addToHistory={addToHistory}
        // Snapshot Props
        snapshots={snapshots}
        onSaveSnapshot={saveSnapshot}
        onLoadSnapshot={loadSnapshot}
        // Tabs
        onTabChange={(t) => setIsLocked(t === 'fabricate')}
        // Speculative
        isRecording={isRecording}
        onToggleRecording={handleToggleRecording}
        // QR
        onQRScan={handleQRScan}
      />
      
      <div className="absolute top-8 left-8 pointer-events-none select-none z-10 mix-blend-difference">
        <h1 className="text-3xl font-bold tracking-tighter text-white mb-0 leading-none font-sans">
          WAVE<span className="text-cyan-400">FORGE</span>
        </h1>
        <div className="h-[1px] w-12 bg-white/50 my-2"></div>
        <p className="text-[9px] text-white/70 max-w-[200px] font-mono tracking-widest uppercase">
          Parametric Design Studio v3.0<br/>
          System Ready.
        </p>
      </div>
    </div>
  );
}
