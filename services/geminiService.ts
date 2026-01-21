
import { GoogleGenAI, Type } from "@google/genai";
import { WaveLayer, SimulationParams, MAX_WAVES } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// We only need the parameters for the layers and global settings
const responseSchema = {
  type: Type.OBJECT,
  properties: {
    description: { type: Type.STRING, description: "Short rationale for the design choices." },
    calmness: { type: Type.NUMBER, description: "0.0 (Chaotic) to 1.0 (Placid)" },
    displacementScale: { type: Type.NUMBER, description: "Height of waves, 10.0 to 60.0" },
    hue: { type: Type.NUMBER, description: "Color hue 0.0 to 1.0" },
    waveCount: { type: Type.INTEGER, description: "Number of interfering waves 1 to 10" },
    layers: {
      type: Type.ARRAY,
      description: "Array of wave layer parameters",
      items: {
        type: Type.OBJECT,
        properties: {
          amplitude: { type: Type.NUMBER },
          frequency: { type: Type.NUMBER },
          directionAngle: { type: Type.NUMBER, description: "Direction in radians 0 to 6.28" },
          speed: { type: Type.NUMBER },
        },
        required: ["amplitude", "frequency", "directionAngle", "speed"]
      }
    }
  },
  required: ["calmness", "displacementScale", "hue", "waveCount", "layers"]
};

export const generateWaveParams = async (prompt: string): Promise<{ params: Partial<SimulationParams>, layers: WaveLayer[], reasoning: string }> => {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Generate a parametric wave field configuration for 3D printing art based on this concept: "${prompt}".
      
      Technical constraints:
      - calmness: 0.0 is very noisy/jagged, 1.0 is smooth.
      - displacementScale: Determines physical height (Z-axis).
      - layers: Combine low frequency (base shape) and high frequency (detail) waves.
      - Output exactly ${MAX_WAVES} layers or fewer.
      `,
      config: {
        responseMimeType: "application/json",
        responseSchema: responseSchema,
      }
    });

    const data = JSON.parse(response.text || "{}");
    return parseGeminiResponse(data);

  } catch (error) {
    console.error("Gemini Generation Error:", error);
    throw new Error("Failed to generate art parameters.");
  }
};

export const generateWaveFromImage = async (imageBase64: string): Promise<{ params: Partial<SimulationParams>, layers: WaveLayer[], reasoning: string }> => {
    try {
        // Strip header if present
        const cleanBase64 = imageBase64.replace(/^data:image\/(png|jpeg|jpg);base64,/, "");

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: {
                parts: [
                    {
                        text: `Analyze this image as a memory. Extract the emotional sentiment and visual flow to create a parametric 3D wave art piece.
                        If the image is calm, make the waves smooth. If chaotic, make them jagged. Match the color hue.`
                    },
                    {
                        inlineData: {
                            mimeType: 'image/png', // Assuming png/jpeg compatible
                            data: cleanBase64
                        }
                    }
                ]
            },
            config: {
                responseMimeType: "application/json",
                responseSchema: responseSchema,
            }
        });

        const data = JSON.parse(response.text || "{}");
        return parseGeminiResponse(data);
    } catch (error) {
        console.error("Gemini Vision Error:", error);
        throw new Error("Failed to analyze memory image.");
    }
};

const parseGeminiResponse = (data: any): { params: Partial<SimulationParams>, layers: WaveLayer[], reasoning: string } => {
    // Transform JSON into our internal types
    const layers: WaveLayer[] = (data.layers || []).slice(0, MAX_WAVES).map((l: any) => ({
      amplitude: l.amplitude ?? Math.random(),
      frequency: l.frequency ?? 0.01,
      directionX: Math.cos(l.directionAngle ?? 0),
      directionY: Math.sin(l.directionAngle ?? 0),
      speed: l.speed ?? 0.1,
      phase: Math.random() * Math.PI * 2
    }));

    // Pad if fewer than needed
    while(layers.length < MAX_WAVES) {
      layers.push({ amplitude: 0, frequency: 0, directionX: 0, directionY: 0, speed: 0, phase: 0 });
    }

    return {
      params: {
        calmness: data.calmness,
        displacementScale: data.displacementScale,
        waveCount: Math.min(Math.max(data.waveCount, 1), MAX_WAVES),
        colorHsl: [data.hue || 0.5, 0.8, 0.8] as [number, number, number],
      },
      layers,
      reasoning: data.description
    };
};
