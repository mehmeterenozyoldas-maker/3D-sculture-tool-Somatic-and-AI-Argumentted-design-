
import React from 'react';
import { ExportStats } from '../types';

interface ExportModalProps {
    type: string;
    stats: ExportStats;
    onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({ type, stats, onClose }) => {
    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md p-4 animate-in fade-in duration-300">
            <div className="bg-black border border-white/10 w-full max-w-sm relative overflow-hidden group">
                {/* Decorative lines */}
                <div className="absolute top-0 left-0 w-2 h-2 border-t border-l border-cyan-400"/>
                <div className="absolute top-0 right-0 w-2 h-2 border-t border-r border-cyan-400"/>
                <div className="absolute bottom-0 left-0 w-2 h-2 border-b border-l border-cyan-400"/>
                <div className="absolute bottom-0 right-0 w-2 h-2 border-b border-r border-cyan-400"/>

                <div className="p-8 relative z-10">
                    <div className="mb-6 border-b border-white/10 pb-4">
                        <h3 className="text-sm font-bold text-white uppercase tracking-[0.2em] mb-1">Export Sequence</h3>
                        <p className="text-[10px] font-mono text-cyan-400 animate-pulse">
                            GENERATING {type.toUpperCase()} BUFFER...
                        </p>
                    </div>

                    <div className="space-y-4 mb-8">
                        <div className="flex justify-between items-center">
                            <span className="text-[10px] text-white/40 uppercase tracking-widest">Bounds (mm)</span>
                            <span className="font-mono text-white text-xs">
                                {stats.dimensions.x.toFixed(0)} × {stats.dimensions.y.toFixed(0)} × {stats.dimensions.z.toFixed(0)}
                            </span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-[10px] text-white/40 uppercase tracking-widest">Volume</span>
                            <span className="font-mono text-white text-xs">{stats.volume.toFixed(1)} cm³</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-[10px] text-white/40 uppercase tracking-widest">Vertices</span>
                            <span className="font-mono text-cyan-400 text-xs">{(stats.vertexCount / 1000).toFixed(1)}k</span>
                        </div>
                    </div>

                    <button 
                        onClick={onClose}
                        className="w-full py-4 bg-white/5 hover:bg-cyan-400 hover:text-black border border-white/10 hover:border-cyan-400 transition-all font-bold text-xs uppercase tracking-[0.2em]"
                    >
                        Terminate
                    </button>
                </div>
                
                {/* Background scanning effect */}
                <div className="absolute inset-0 bg-gradient-to-b from-transparent via-cyan-400/5 to-transparent translate-y-[-100%] group-hover:translate-y-[100%] transition-transform duration-1000 pointer-events-none" />
            </div>
        </div>
    );
};
