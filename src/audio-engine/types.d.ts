export interface AudioEngineOptions {
  lowPassFreq?: number;
  delayTime?: number;
  distortionAmount?: number;
}

export interface FxState {
  lowpass: number;
  delay: number;
  distortion: number;
}
