

import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

export class VisionManager {
    landmarker: FaceLandmarker | null = null;
    isReady = false;
    
    async init() {
        if (this.landmarker) return;
        
        try {
            const filesetResolver = await FilesetResolver.forVisionTasks(
                "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
            );
            this.landmarker = await FaceLandmarker.createFromOptions(filesetResolver, {
                baseOptions: {
                    modelAssetPath: `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
                    delegate: "GPU"
                },
                outputFaceBlendshapes: true,
                outputFaceLandmarks: true,
                runningMode: "VIDEO",
                numFaces: 1
            });
            this.isReady = true;
            console.log("VisionManager: Model Loaded");
        } catch (e) {
            console.error("VisionManager: Failed to load model", e);
            // We catch the error so the app doesn't crash, 
            // the user just won't be able to use Somatic mode.
        }
    }

    detect(video: HTMLVideoElement, time: number) {
        if(!this.landmarker || !this.isReady) return null;
        try {
            return this.landmarker.detectForVideo(video, time);
        } catch (e) {
            console.warn("VisionManager: Detection error", e);
            return null;
        }
    }
}
export const visionManager = new VisionManager();