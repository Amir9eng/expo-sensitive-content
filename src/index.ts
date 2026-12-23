import { CodedError } from 'expo';

import type {
  AnalysisPolicy,
  AnalyzeVideoOptions,
  SensitiveContentType,
  SensitivityAnalysis,
} from './ExpoSensitiveContent.types';
import NativeModule, { type NativeAnalysis } from './ExpoSensitiveContentModule';

export * from './ExpoSensitiveContent.types';

function native() {
  if (!NativeModule || !NativeModule.isAvailable()) {
    throw new CodedError('ERR_UNAVAILABLE', 'Sensitive Content Analysis needs iOS 17 or later.');
  }
  return NativeModule;
}

/** `true` on iOS 17 and later. `false` on older iOS, Android and web. */
export function isAvailable(): boolean {
  return NativeModule?.isAvailable() ?? false;
}

/**
 * Whether checks are on, and which kind of warning the user wants. Read it each time you show content: the user can
 * change it in Settings while your app runs. Resolves `'disabled'` where the module isn't available.
 */
export async function getPolicy(): Promise<AnalysisPolicy> {
  if (!isAvailable()) return 'disabled';
  return await native().getPolicy();
}

/**
 * Checks an image on the device, before you show it. `uri`: `file://` (from expo-image-picker, a download, the
 * camera) or `https://` (downloaded to a temporary file, then deleted). Nothing is sent to Apple.
 *
 * When the policy is `'disabled'`, Apple doesn't check and this resolves `isSensitive: false`.
 * @throws `ERR_UNAVAILABLE`, `ERR_INVALID_URI`, `ERR_FILE_NOT_FOUND`, `ERR_DOWNLOAD_FAILED`, `ERR_ANALYSIS_FAILED`
 */
export async function analyzeImage(uri: string): Promise<SensitivityAnalysis> {
  return analysis(await native().analyzeImage(uri));
}

/**
 * Checks a video file (`file://` only) on the device. Long videos take a while: pass `onProgress` to show progress
 * and `signal` to cancel.
 * @throws `ERR_UNAVAILABLE`, `ERR_INVALID_URI`, `ERR_FILE_NOT_FOUND`, `ERR_ANALYSIS_FAILED`, `ERR_CANCELLED`
 */
export async function analyzeVideo(
  uri: string,
  { signal, onProgress }: AnalyzeVideoOptions = {}
): Promise<SensitivityAnalysis> {
  const module = native();
  if (signal?.aborted) throw cancelled();
  // A job id ties progress events and cancelling to this one call.
  const jobId = signal || onProgress ? `video-${++nextJob}` : null;

  const subscription =
    onProgress && jobId
      ? module.addListener('onVideoProgress', (event) => {
          if (event.jobId === jobId) onProgress(event.fraction);
        })
      : null;

  try {
    const run = module.analyzeVideo(uri, { jobId, reportProgress: !!onProgress });
    if (!signal || !jobId) return analysis(await run);

    // Like `fetch`: the promise fails the moment the signal aborts. Swift stops Apple's work in the background.
    return await new Promise<SensitivityAnalysis>((resolve, reject) => {
      const onAbort = () => {
        module.cancel(jobId);
        reject(cancelled());
      };
      signal.addEventListener('abort', onAbort, { once: true });
      run
        .then((result) => resolve(analysis(result)), reject)
        .finally(() => signal.removeEventListener('abort', onAbort));
    });
  } finally {
    subscription?.remove();
  }
}

let nextJob = 0;

function cancelled() {
  return new CodedError('ERR_CANCELLED', 'The work was cancelled.');
}

function analysis(result: NativeAnalysis): SensitivityAnalysis {
  const out: SensitivityAnalysis = { isSensitive: result.isSensitive };
  if (result.detectedTypes) out.detectedTypes = result.detectedTypes as SensitiveContentType[];
  // `!= null` is true for a value, false for both `null` and `undefined`.
  if (result.shouldIndicateSensitivity != null) {
    out.shouldIndicateSensitivity = result.shouldIndicateSensitivity;
    out.shouldInterruptVideo = result.shouldInterruptVideo ?? false;
    out.shouldMuteAudio = result.shouldMuteAudio ?? false;
  }
  return out;
}
