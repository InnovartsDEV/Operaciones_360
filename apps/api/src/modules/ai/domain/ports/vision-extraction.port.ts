export const VISION_EXTRACTION_PORT = Symbol('VISION_EXTRACTION_PORT');

export interface VisionImage {
  mimeType: string;
  base64: string;
}

export interface VisionExtractionPort {
  extractJson(params: {
    systemPrompt: string;
    userPrompt: string;
    images: VisionImage[];
  }): Promise<unknown>;
}
