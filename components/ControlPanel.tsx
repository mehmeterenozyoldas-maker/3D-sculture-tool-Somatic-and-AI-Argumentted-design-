
import React, { useState } from 'react';
import { SimulationParams, ControlMode, Snapshot, PrinterProfile } from '../types';
import { RECIPES, TOOLTIPS, PRINTERS } from '../constants';
import { exportToSTL, exportToGLTF, exportToHeightMap, exportToLaserSVG, exportToPlotterSVG, calculateMeshStats, generateShareUrl } from '../utils/exportUtils';
import { WaveLayer } from '../types';
import { ExportModal } from './ExportModal';
import { QRCodeSVG } from 'qrcode.react';
import { xrStore } from '../utils/xrStore';
import { QRScanner } from './QRScanner';

// --- ICONS (Geometric/Futuristic) ---
const Icons = {
  Menu: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>,
  Undo: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>,
  Redo: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13"/></svg>,
  Manual: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="2" y="2" width="20" height="20" rx="2"/><circle cx="12" cy="12" r="4"/><path d="M12 2v4"/><path d="M12 18v4"/><path d="M2 12h4"/><path d="M18 12h4"/></svg>,
  Audio: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>,
  Somatic: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>,
  Upload: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>,
  Download: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>,
  Scan: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><rect x="7" y="7" width="10" height="10" rx="1"/></svg>,
  AR: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M8 12h8"/><path d="M12 8v8"/></svg>,
  Printer: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>,
  Record: () => <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"/></svg>,
  Stop: () => <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="4" width="16" height="16"/></svg>,
  Share: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>,
  ChevronDown: () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6"/></svg>
};

interface ControlPanelProps {
  params: SimulationParams;
  layers: WaveLayer[];
  setParams: (p: Partial<SimulationParams>) => void;
  setLayers: (l: WaveLayer[]) => void;
  onApplyAi: (prompt: string) => void;
  onApplyImageAi: (base64: string) => void;
  isThinking: boolean;
  reasoning: string | null;
  onToggleWebcam: (show: boolean) => void;
  webcamActive: boolean;
  timeRef: React.MutableRefObject<number>;
  seismographDataRef: React.MutableRefObject<Float32Array>;
  
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  addToHistory: () => void;

  snapshots: Snapshot[];
  onSaveSnapshot: () => void;
  onLoadSnapshot: (s: Snapshot) => void;
  
  onTabChange: (tab: string) => void;

  isRecording: boolean;
  onToggleRecording: () => void;
  
  onQRScan: (url: string) => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({ 
  params, layers, setParams, setLayers, onApplyAi, onApplyImageAi, isThinking, reasoning,
  onToggleWebcam, webcamActive, timeRef, seismographDataRef, onUndo, onRedo, canUndo, canRedo, addToHistory,
  snapshots, onSaveSnapshot, onLoadSnapshot, onTabChange, isRecording, onToggleRecording, onQRScan
}) => {
  const [prompt, setPrompt] = useState("");
  const [isExpanded, setIsExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<'create' | 'visuals' | 'speculative' | 'twin' | 'fabricate'>('create');
  const [exportModalData, setExportModalData] = useState<any>(null);
  const [shareUrl, setShareUrl] = useState<string>("");
  const [showScanner, setShowScanner] = useState(false);

  const handleTabChange = (t: any) => {
      setActiveTab(t);
      onTabChange(t);
  };

  const handleAiSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (prompt.trim()) onApplyAi(prompt);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
          const reader = new FileReader();
          reader.onloadend = () => {
              const base64 = reader.result as string;
              onApplyImageAi(base64);
          };
          reader.readAsDataURL(file);
      }
  };

  const modes: {id: ControlMode, label: string, icon: React.FC}[] = [
      { id: 'manual', label: 'MANUAL', icon: Icons.Manual },
      { id: 'audio', label: 'AUDIO', icon: Icons.Audio },
      { id: 'somatic', label: 'SOMATIC', icon: Icons.Somatic },
  ];

  const handleExportClick = (type: 'stl' | 'glb' | 'cnc' | 'laser' | 'plotter') => {
      const stats = calculateMeshStats(params, layers, seismographDataRef.current);
      setExportModalData({ type, stats });
      setTimeout(() => {
          if (type === 'stl') exportToSTL(params, layers, timeRef.current, seismographDataRef.current);
          if (type === 'glb') exportToGLTF(params, layers, timeRef.current, seismographDataRef.current);
          if (type === 'cnc') exportToHeightMap(params, layers, timeRef.current, seismographDataRef.current);
          if (type === 'laser') exportToLaserSVG(params, layers, timeRef.current, seismographDataRef.current);
          if (type === 'plotter') exportToPlotterSVG(params, layers, timeRef.current, seismographDataRef.current);
      }, 500);
  };

  const handleMouldExport = () => {
      const mouldParams = { ...params, invert: true, solidBase: true };
      const stats = calculateMeshStats(mouldParams, layers, seismographDataRef.current);
      setExportModalData({ type: 'mould stl', stats });
      setTimeout(() => {
          exportToSTL(mouldParams, layers, timeRef.current, seismographDataRef.current);
      }, 500);
  };

  const generateLink = () => {
      const url = generateShareUrl(params, layers);
      setShareUrl(url);
  };

  const handleARAttempt = async () => {
      try {
          await xrStore.enterAR();
      } catch(e) {
          console.warn("AR Error:", e);
          alert("WebXR AR not supported on this device/browser.");
      }
  };

  const cost = (calculateMeshStats(params, layers).volume * 1.24 * 0.02).toFixed(2);

  // --- 2035 UI COMPONENTS ---
  
  return (
    <>
    {/* Main Floating Panel */}
    <div className={`fixed bottom-6 right-6 top-6 w-[380px] bg-black/80 backdrop-blur-2xl border border-white/10 text-white transition-all duration-500 shadow-2xl z-50 flex flex-col ${isExpanded ? 'translate-x-0' : 'translate-x-[360px]'}`}>
      
      {/* --- HUD HEADER --- */}
      <div className="flex items-center justify-between p-4 border-b border-white/10 bg-white/5">
        <div className="flex items-center gap-3">
             <div onClick={() => setIsExpanded(!isExpanded)} className="cursor-pointer text-cyan-400 hover:text-white transition-colors">
                <Icons.Menu />
             </div>
             <h2 className="font-bold tracking-[0.2em] text-[10px] text-white/50 uppercase font-sans">System Control</h2>
        </div>
        
        <div className="flex items-center gap-1">
            <button 
                onClick={(e) => { e.stopPropagation(); onUndo(); }} 
                disabled={!canUndo}
                className={`p-2 hover:text-cyan-400 transition-colors ${!canUndo ? 'opacity-20' : 'opacity-100'}`}
            >
                <Icons.Undo />
            </button>
            <button 
                onClick={(e) => { e.stopPropagation(); onRedo(); }} 
                disabled={!canRedo}
                className={`p-2 hover:text-cyan-400 transition-colors ${!canRedo ? 'opacity-20' : 'opacity-100'}`}
            >
                <Icons.Redo />
            </button>
        </div>
      </div>

      {/* --- TAB NAVIGATION (Segmented) --- */}
      <div className="flex border-b border-white/10">
          {['create', 'visuals', 'speculative', 'twin', 'fabricate'].map(t => (
             <button 
                key={t}
                onClick={() => handleTabChange(t)}
                className={`flex-1 py-4 text-[9px] font-bold uppercase tracking-wider transition-all relative overflow-hidden group ${activeTab === t ? 'text-cyan-400' : 'text-white/30 hover:text-white/60'}`}
             >
                 <span className="relative z-10">{t}</span>
                 {activeTab === t && <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-cyan-400 shadow-[0_0_10px_rgba(0,240,255,0.5)]" />}
                 <div className="absolute inset-0 bg-white/5 opacity-0 group-hover:opacity-100 transition-opacity" />
             </button>
          ))}
      </div>

      {/* --- SCROLLABLE CONTENT AREA --- */}
      <div className="flex-1 overflow-y-auto p-6 space-y-8 custom-scrollbar">
            
            {/* CREATE TAB */}
            {activeTab === 'create' && (
                <>
                    {/* Mode Selector */}
                    <div className="grid grid-cols-3 gap-2 p-1 bg-white/5 border border-white/10">
                        {modes.map(m => (
                            <button
                                key={m.id}
                                onClick={() => { addToHistory(); setParams({ mode: m.id }); }}
                                className={`py-3 flex flex-col items-center justify-center gap-2 transition-all duration-300 ${params.mode === m.id ? 'bg-cyan-400/10 text-cyan-400 shadow-[inset_0_0_10px_rgba(0,240,255,0.1)]' : 'text-white/30 hover:text-white hover:bg-white/5'}`}
                            >
                                <m.icon />
                                <span className="text-[8px] font-bold tracking-widest">{m.label}</span>
                            </button>
                        ))}
                    </div>

                    {/* AI Prompt */}
                    <div className="space-y-2 group">
                        <div className="flex justify-between">
                            <label className="text-[9px] font-bold text-white/40 uppercase tracking-widest">Generative Input</label>
                            {isThinking && <span className="text-[9px] text-cyan-400 animate-pulse">PROCESSING...</span>}
                        </div>
                        <form onSubmit={handleAiSubmit} className="relative">
                            <input 
                                value={prompt} onChange={(e) => setPrompt(e.target.value)}
                                placeholder="Input wave parameters or emotional state..."
                                className="w-full bg-transparent border-b border-white/20 py-3 text-sm font-mono text-cyan-400 focus:border-cyan-400 outline-none placeholder-white/20 transition-colors"
                            />
                            <button disabled={isThinking} className="absolute right-0 top-2 bottom-2 px-2 text-white/30 hover:text-cyan-400 transition-colors">
                                <span className="text-xl">→</span>
                            </button>
                        </form>
                        {reasoning && (
                            <div className="text-[9px] font-mono text-white/60 bg-white/5 p-3 border-l border-cyan-400 mt-2">
                                <span className="text-cyan-400">SYS.MSG:</span> {reasoning}
                            </div>
                        )}
                    </div>

                    {/* Recipes / Data Cards */}
                    <div className="space-y-2">
                        <label className="text-[9px] font-bold text-white/40 uppercase tracking-widest">Presets</label>
                        <div className="grid grid-cols-1 gap-2">
                            {RECIPES.map(r => (
                                <button key={r.name} 
                                    onClick={() => { addToHistory(); setParams(r.params); setLayers(r.layers); }}
                                    className="flex items-center justify-between p-3 bg-white/5 hover:bg-white/10 border border-white/5 hover:border-cyan-400/30 transition-all group text-left"
                                >
                                    <div>
                                        <div className="text-xs font-bold text-white group-hover:text-cyan-400 font-sans tracking-wide uppercase">{r.name}</div>
                                        <div className="text-[9px] text-white/30 font-mono">{r.description}</div>
                                    </div>
                                    <div className="opacity-0 group-hover:opacity-100 text-cyan-400 text-[10px]">LOAD</div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Snapshots */}
                    <div className="space-y-2 pt-4 border-t border-white/10">
                        <div className="flex justify-between items-center">
                            <label className="text-[9px] font-bold text-white/40 uppercase tracking-widest">Local Storage</label>
                            <button onClick={onSaveSnapshot} className="text-[9px] text-cyan-400 hover:text-white uppercase font-bold tracking-wider hover:underline decoration-cyan-400 underline-offset-4">
                                [+ SAVE STATE]
                            </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            {snapshots.map(snap => (
                                <button key={snap.id} onClick={() => onLoadSnapshot(snap)} className="p-2 bg-white/5 hover:bg-cyan-400/20 border border-white/5 text-left transition-colors">
                                    <div className="text-[10px] font-mono text-white/70">{snap.name}</div>
                                    <div className="text-[8px] text-white/30">{new Date(snap.timestamp).toLocaleTimeString()}</div>
                                </button>
                            ))}
                            {snapshots.length === 0 && <div className="col-span-2 text-[9px] text-white/20 font-mono py-2 text-center border border-white/5 border-dashed">NO DATA FOUND</div>}
                        </div>
                    </div>
                </>
            )}

            {/* VISUALS TAB */}
            {activeTab === 'visuals' && (
                <div className="space-y-8">
                    <Slider label="DISPLACEMENT_SCALE" value={params.displacementScale} min={0} max={100} onChange={v => setParams({displacementScale:v})} onInteractionStart={addToHistory} tooltip="displacementScale" />
                    <Slider label="WAVE_INTERFERENCE" value={params.waveCount} min={1} max={10} step={1} onChange={v => setParams({waveCount:v})} onInteractionStart={addToHistory} />
                    <Slider label="SURFACE_ROUGHNESS" value={params.roughness} min={0} max={1} step={0.01} onChange={v => setParams({roughness:v})} onInteractionStart={addToHistory} tooltip="roughness" />
                    <Slider label="PHOTON_HUE" value={params.colorHsl[0]} min={0} max={1} step={0.01} gradient onChange={v => setParams({colorHsl:[v, params.colorHsl[1], params.colorHsl[2]]})} onInteractionStart={addToHistory} />
                    
                    <div className="flex items-center justify-between pt-4 border-t border-white/10">
                        <span className="text-[10px] font-bold text-white/50 tracking-widest uppercase">Caustics Simulation</span>
                        <Toggle value={params.showCaustics} onChange={v => { addToHistory(); setParams({showCaustics:v}) }} />
                    </div>
                </div>
            )}
            
            {/* SPECULATIVE TAB */}
            {activeTab === 'speculative' && (
                <div className="space-y-6">
                    {/* Seismograph Card */}
                    <div className="relative group border border-white/10 p-5 bg-gradient-to-br from-purple-900/10 to-transparent">
                         <div className="absolute top-0 left-0 w-1 h-full bg-purple-500/50" />
                         <div className="flex justify-between items-start mb-4">
                             <h3 className="font-bold text-purple-400 text-[10px] uppercase tracking-[0.2em]">Audio Seismograph</h3>
                             <Icons.Record />
                         </div>
                         <p className="text-[9px] font-mono text-white/50 mb-4 leading-relaxed">
                             Maps temporal audio data to physical geometry. Y-Axis represents conversation timeline.
                         </p>
                         <div className="flex gap-2">
                             <button 
                                onClick={() => { 
                                    setParams({ speculativeMode: 'seismograph' });
                                    onToggleRecording();
                                }}
                                className={`flex-1 py-2 text-[9px] font-bold uppercase tracking-wider border transition-all ${isRecording ? 'bg-red-500 text-white border-red-500 animate-pulse' : 'bg-transparent border-white/20 text-white hover:border-white'}`}
                             >
                                 {isRecording ? 'STOP CAPTURE' : 'INITIATE CAPTURE'}
                             </button>
                             {params.speculativeMode === 'seismograph' && (
                                <button onClick={() => setParams({ speculativeMode: 'none' })} className="px-3 border border-white/10 hover:bg-white/10 text-white/50">CLR</button>
                             )}
                         </div>
                    </div>

                    {/* Vision Card */}
                    <div className="relative group border border-white/10 p-5 bg-gradient-to-br from-pink-900/10 to-transparent">
                         <div className="absolute top-0 left-0 w-1 h-full bg-pink-500/50" />
                         <div className="flex justify-between items-start mb-4">
                             <h3 className="font-bold text-pink-400 text-[10px] uppercase tracking-[0.2em]">Memory Encapsulation</h3>
                             <Icons.Upload />
                         </div>
                         <p className="text-[9px] font-mono text-white/50 mb-4 leading-relaxed">
                             Vision model sentiment extraction. Upload visual data to generate topographical map.
                         </p>
                         <label className="block w-full cursor-pointer group/upload">
                             <div className="w-full py-4 border border-dashed border-pink-500/30 flex items-center justify-center group-hover/upload:border-pink-500/60 transition-colors bg-pink-500/5 hover:bg-pink-500/10">
                                 {isThinking ? (
                                     <span className="text-[9px] text-pink-400 animate-pulse font-mono">ANALYZING DATA STREAM...</span>
                                 ) : (
                                     <span className="text-[9px] text-pink-300 font-bold uppercase tracking-wider">Select Image Source</span>
                                 )}
                             </div>
                             <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                         </label>
                    </div>
                </div>
            )}

            {/* TWIN TAB */}
            {activeTab === 'twin' && (
                <div className="space-y-6">
                    <div className="space-y-4">
                        <label className="text-[9px] font-bold text-white/40 uppercase tracking-widest">Hardware Profile</label>
                        <div className="relative">
                             <select 
                                value={params.selectedPrinter}
                                onChange={(e) => setParams({ selectedPrinter: e.target.value, showPrinterBed: true })}
                                className="w-full bg-white/5 text-xs p-3 border border-white/20 text-white outline-none appearance-none font-mono focus:border-cyan-400 transition-colors"
                             >
                                 {PRINTERS.map(p => <option key={p.name} value={p.name} className="bg-black">{p.name}</option>)}
                             </select>
                             <div className="absolute right-3 top-3 text-white/30 pointer-events-none"><Icons.ChevronDown /></div>
                        </div>
                        
                        <div className="flex items-center justify-between py-2">
                             <span className="text-[10px] text-white/60">Toggle Build Volume</span>
                             <Toggle value={params.showPrinterBed} onChange={v => setParams({showPrinterBed:v})} size="sm" />
                        </div>
                        
                        <div className="grid grid-cols-2 gap-3 mt-6">
                            <button onClick={handleARAttempt} className="py-3 bg-cyan-400/10 hover:bg-cyan-400/20 border border-cyan-400/50 text-cyan-300 text-[9px] font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all">
                                <Icons.AR /> View In AR
                            </button>
                             <button onClick={() => handleExportClick('glb')} className="py-3 bg-white/5 hover:bg-white/10 border border-white/10 text-white text-[9px] font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all">
                                <Icons.Download /> Download GLB
                             </button>
                        </div>

                        <div className="border border-white/10 p-4 bg-white/5 mt-4">
                            <div className="flex justify-between items-end">
                                <div>
                                    <div className="text-[9px] text-white/40 uppercase tracking-widest mb-1">Material Est.</div>
                                    <div className="text-xl font-mono text-cyan-400 font-bold">${cost}</div>
                                </div>
                                <div className="text-[9px] font-mono text-white/30">PLA @ $20/kg</div>
                            </div>
                        </div>

                        <div className="flex gap-2 mt-4">
                             <button onClick={generateLink} className="flex-1 py-3 bg-white/5 hover:bg-white/10 border border-white/10 text-[9px] font-bold uppercase tracking-wider flex items-center justify-center gap-2">
                                 <Icons.Share /> Share Link
                             </button>
                             <button onClick={() => setShowScanner(true)} className="flex-1 py-3 bg-white/5 hover:bg-white/10 border border-white/10 text-[9px] font-bold uppercase tracking-wider flex items-center justify-center gap-2">
                                 <Icons.Scan /> Scan QR
                             </button>
                        </div>
                        
                        {shareUrl && (
                             <div className="flex justify-center p-4 bg-white mt-4 border-2 border-cyan-400">
                                 <QRCodeSVG value={shareUrl} size={100} />
                             </div>
                        )}
                    </div>
                </div>
            )}

            {/* FABRICATE TAB */}
            {activeTab === 'fabricate' && (
                <div className="space-y-8">
                    <div className="border border-red-500/30 p-4 bg-red-900/5">
                        <label className="text-[9px] font-bold text-red-400 uppercase tracking-widest block mb-4">Geometry Analysis</label>
                        <div className="flex items-center justify-between mb-3">
                             <span className="text-[10px] text-white/70 font-mono">OVERHANG_DETECT (>45°)</span>
                             <Toggle value={params.showOverhangs} onChange={v => setParams({showOverhangs:v})} />
                        </div>
                        <div className="flex items-center justify-between">
                             <span className="text-[10px] text-white/70 font-mono">INVERT_NORMALS (MOULD)</span>
                             <Toggle value={params.invert} onChange={v => { addToHistory(); setParams({invert:v}) }} />
                        </div>
                    </div>

                    <div className="space-y-4">
                         <div className="flex items-center justify-between">
                            <span className="text-[9px] font-bold text-white/40 uppercase tracking-widest">Base Generation</span>
                            <Toggle value={params.solidBase} onChange={v => setParams({solidBase:v})} size="sm" />
                         </div>

                        <div className="grid grid-cols-2 gap-3">
                            <button onClick={() => handleExportClick('stl')} className="py-4 bg-cyan-400 hover:bg-cyan-300 text-black font-bold text-xs uppercase tracking-widest transition-all">
                                EXPORT STL
                            </button>
                            <button onClick={handleMouldExport} className="py-4 bg-transparent border border-pink-500 text-pink-500 hover:bg-pink-500 hover:text-black font-bold text-xs uppercase tracking-widest transition-all">
                                EXPORT MOULD
                            </button>
                        </div>
                        
                        <div className="grid grid-cols-3 gap-2 mt-4">
                            {['cnc', 'laser', 'plotter'].map((type: any) => (
                                <button key={type} onClick={() => handleExportClick(type)} className="py-2 border border-white/10 hover:border-cyan-400 hover:text-cyan-400 text-[9px] font-bold uppercase tracking-wider transition-all">
                                    {type}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

      </div>
    </div>
    
    {exportModalData && (
        <ExportModal 
            type={exportModalData.type} 
            stats={exportModalData.stats} 
            onClose={() => setExportModalData(null)} 
        />
    )}

    {showScanner && (
        <QRScanner 
            onClose={() => setShowScanner(false)} 
            onScan={(url) => {
                setShowScanner(false);
                onQRScan(url);
            }} 
        />
    )}
    </>
  );
};

const Slider: React.FC<any> = ({ label, value, min, max, step=1, onChange, onInteractionStart, tooltip, gradient }) => (
    <div className="group relative">
        <div className="flex justify-between items-baseline mb-2">
            <span className="text-[9px] font-bold text-white/40 uppercase tracking-widest">{label}</span>
            <span className="font-mono text-cyan-400 text-xs">{value.toFixed(2)}</span>
        </div>
        <div className="relative h-4 flex items-center">
            <input 
                type="range" min={min} max={max} step={step} value={value} 
                onChange={(e) => onChange(parseFloat(e.target.value))}
                onPointerDown={onInteractionStart}
                className="w-full z-20 opacity-0 cursor-pointer absolute inset-0"
            />
            {/* Custom Track */}
            <div className={`w-full h-[1px] ${gradient ? 'bg-gradient-to-r from-red-500 via-green-500 to-blue-500' : 'bg-white/20'}`}></div>
            {/* Custom Thumb */}
            <div 
                className="absolute h-3 w-3 bg-black border border-cyan-400 shadow-[0_0_10px_rgba(0,240,255,0.8)] z-10 pointer-events-none transition-transform duration-75"
                style={{ left: `calc(${((value - min) / (max - min)) * 100}% - 6px)` }}
            />
        </div>
        
        {tooltip && TOOLTIPS[tooltip] && (
            <div className="absolute bottom-full left-0 w-48 p-3 bg-black/90 border border-white/20 text-[9px] font-mono text-white/70 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 mb-2">
                {TOOLTIPS[tooltip]}
            </div>
        )}
    </div>
);

const Toggle: React.FC<{ value: boolean, onChange: (v: boolean) => void, size?: 'sm'|'md' }> = ({ value, onChange, size='md' }) => (
    <button 
        onClick={() => onChange(!value)}
        className={`${size==='sm'?'w-8 h-4':'w-10 h-5'} relative transition-all duration-300`}
    >
        <div className={`absolute inset-0 border ${value ? 'border-cyan-400 bg-cyan-400/10' : 'border-white/20'}`} />
        <div className={`absolute top-1 bottom-1 w-0.5 bg-current transition-all duration-300 ${value ? 'left-[calc(100%-4px)] bg-cyan-400 shadow-[0_0_8px_cyan]' : 'left-1 bg-white/30'}`} />
    </button>
);
