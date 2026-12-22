/**
 * What the user asked for in Settings, which decides how your app should react.
 * - `disabled`: nothing is checked. Neither setting is on, the user turned warnings off for your app, or the app lacks
 *   the entitlement. Every analysis then says "not sensitive".
 * - `simpleInterventions`: an adult turned on **Sensitive Content Warning**. Keep it short: blur, with a "Show" button.
 * - `descriptiveInterventions`: **Communication Safety** is on, usually a child's device. Explain more, in simple
 *   words, and point to help.
 */
export type AnalysisPolicy = 'disabled' | 'simpleInterventions' | 'descriptiveInterventions';

/** What was found. Reported from iOS 27. */
export type SensitiveContentType = 'sexuallyExplicit' | 'goreOrViolence';

export type SensitivityAnalysis = {
  /** `true` if the image or video may contain nudity (or, from iOS 27, graphic violence). */
  isSensitive: boolean;
  /** Which kinds of sensitive content were found. iOS 27 and later; `undefined` before. */
  detectedTypes?: SensitiveContentType[];
  /** Apple's advice: show that the content is sensitive. iOS 26 and later. */
  shouldIndicateSensitivity?: boolean;
  /** Apple's advice: stop the video. iOS 26 and later. */
  shouldInterruptVideo?: boolean;
  /** Apple's advice: mute the audio. iOS 26 and later. */
  shouldMuteAudio?: boolean;
};

export type AnalyzeVideoOptions = {
  /** Cancels the analysis: the promise rejects with `ERR_CANCELLED`. */
  signal?: AbortSignal;
  /** Called with 0…1 while the video is read, about 20 times in all. */
  onProgress?: (fraction: number) => void;
};

export type ExpoSensitiveContentModuleEvents = {
  onVideoProgress: (event: { jobId: string; fraction: number }) => void;
};
