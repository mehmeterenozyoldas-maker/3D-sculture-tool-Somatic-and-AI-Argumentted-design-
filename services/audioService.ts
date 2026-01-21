
export class AudioManager {
    ctx: AudioContext | null = null;
    analyser: AnalyserNode | null = null;
    dataArray: Uint8Array | null = null;
    source: MediaStreamAudioSourceNode | null = null;
    isReady = false;

    async init() {
        if(this.ctx && this.ctx.state !== 'closed') return;
        
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            
            // Handle cross-browser audio context
            const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
            this.ctx = new AudioContextClass();
            
            this.analyser = this.ctx.createAnalyser();
            this.analyser.fftSize = 256;
            this.analyser.smoothingTimeConstant = 0.8;
            
            this.source = this.ctx.createMediaStreamSource(stream);
            this.source.connect(this.analyser);
            
            this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);
            this.isReady = true;
            console.log("AudioManager: Listening");
        } catch (e) {
            console.error("AudioManager: Failed to init", e);
            throw e;
        }
    }

    getAnalysis() {
        if(!this.analyser || !this.dataArray || !this.isReady) return { volume: 0, highFreq: 0 };
        
        this.analyser.getByteFrequencyData(this.dataArray);
        
        let sum = 0;
        let highSum = 0;
        const binCount = this.dataArray.length;
        const half = Math.floor(binCount / 2);
        
        // Calculate average volume (amplitude) and high frequency content
        for(let i=0; i<binCount; i++) {
            const val = this.dataArray[i];
            sum += val;
            if(i > half) highSum += val;
        }
        
        const avg = sum / binCount;
        const highAvg = highSum / half;
        
        return { 
            volume: avg / 255.0, // Normalize 0.0 to 1.0
            highFreq: highAvg / 255.0 // Normalize 0.0 to 1.0
        };
    }
    
    stop() {
        if(this.ctx) {
            this.ctx.close();
            this.ctx = null;
            this.isReady = false;
        }
    }
}
export const audioManager = new AudioManager();
