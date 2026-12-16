/**
 * Filter Preset Configuration
 * Snapchat-style creative filters with full control over color grading
 */
export type FilterPreset = {
  name: string;
  // Basic adjustments
  brightness?: number; // -1.0 to 1.0 (0 = no change)
  contrast?: number; // 0.0 to 2.0 (1.0 = no change, <1.0 = less contrast, >1.0 = more contrast)
  saturation?: number; // 0.0 to 3.0 (1.0 = no change, 0.0 = grayscale)
  gamma?: number; // 0.1 to 3.0 (1.0 = no change)
  // Color temperature / tint
  temperature?: number; // -1.0 to 1.0 (0 = neutral, positive = warm, negative = cool)
  tint?: number; // -1.0 to 1.0 (0 = neutral, positive = magenta, negative = green)
  // Optional effects
  vignette?: {
    angle: number; // 0 to 360 (degrees)
    x0: number; // 0.0 to 1.0 (center X)
    y0: number; // 0.0 to 1.0 (center Y)
  };
  grain?: {
    strength: number; // 0.0 to 1.0
  };
};

// Legacy FilterConfig for backward compatibility (used by UI preview)
export type FilterConfig = {
  name: string;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  // Extended fields for full preset support
  gamma?: number;
  temperature?: number;
  tint?: number;
  vignette?: {
    angle: number;
    x0: number;
    y0: number;
  };
  grain?: {
    strength: number;
  };
};
