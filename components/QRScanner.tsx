
import React, { useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

interface QRScannerProps {
    onScan: (decodedText: string) => void;
    onClose: () => void;
}

export const QRScanner: React.FC<QRScannerProps> = ({ onScan, onClose }) => {
    const scannerRef = useRef<Html5Qrcode | null>(null);

    useEffect(() => {
        const startScanner = async () => {
            try {
                const scanner = new Html5Qrcode("reader");
                scannerRef.current = scanner;
                
                await scanner.start(
                    { facingMode: "environment" },
                    {
                        fps: 10,
                        qrbox: { width: 250, height: 250 }
                    },
                    (decodedText) => {
                        onScan(decodedText);
                        scanner.stop().then(() => onClose());
                    },
                    (errorMessage) => {
                        // ignore parse errors
                    }
                );
            } catch (err) {
                console.error("Failed to start scanner", err);
                alert("Camera access failed or not supported.");
                onClose();
            }
        };

        startScanner();

        return () => {
            if (scannerRef.current && scannerRef.current.isScanning) {
                scannerRef.current.stop().catch(console.error);
            }
        };
    }, [onScan, onClose]);

    return (
        <div className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center p-6">
             <div className="w-full max-w-sm relative">
                 <button onClick={onClose} className="absolute -top-12 right-0 text-white/50 hover:text-white uppercase text-xs tracking-widest font-bold">Close [X]</button>
                 
                 <div className="border border-white/10 p-1 relative">
                     {/* Corner Markers */}
                     <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-cyan-400 -translate-x-1 -translate-y-1"/>
                     <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-cyan-400 translate-x-1 -translate-y-1"/>
                     <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-cyan-400 -translate-x-1 translate-y-1"/>
                     <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-cyan-400 translate-x-1 translate-y-1"/>
                     
                     <div className="bg-black relative overflow-hidden">
                        <div id="reader" className="w-full h-64 bg-white/5 opacity-50 grayscale"></div>
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <div className="w-48 h-48 border border-cyan-400/30 animate-pulse relative">
                                <div className="absolute top-1/2 left-0 right-0 h-[1px] bg-cyan-400 shadow-[0_0_10px_cyan]" />
                            </div>
                        </div>
                     </div>
                 </div>
                 
                 <div className="text-center mt-6">
                     <h3 className="text-white font-bold text-sm uppercase tracking-[0.2em] mb-2">Optical Uplink</h3>
                     <p className="text-[10px] font-mono text-white/40">Align Data Matrix within the reticle.</p>
                 </div>
             </div>
        </div>
    );
};
