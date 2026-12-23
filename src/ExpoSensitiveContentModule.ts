import { NativeModule, requireOptionalNativeModule } from 'expo';

import type {
  AnalysisPolicy,
  ExpoSensitiveContentModuleEvents,
} from './ExpoSensitiveContent.types';

// A field iOS doesn't have yet is missing or `null`, depending on how the native side encodes it.
export type NativeAnalysis = {
  isSensitive: boolean;
  detectedTypes?: string[] | null;
  shouldIndicateSensitivity?: boolean | null;
  shouldInterruptVideo?: boolean | null;
  shouldMuteAudio?: boolean | null;
};

// Mirrors the `@JS` methods of the Swift module.
declare class ExpoSensitiveContentNativeModule extends NativeModule<ExpoSensitiveContentModuleEvents> {
  isAvailable(): boolean;
  getPolicy(): Promise<AnalysisPolicy>;
  analyzeImage(uri: string): Promise<NativeAnalysis>;
  analyzeVideo(
    uri: string,
    options: { jobId: string | null; reportProgress: boolean }
  ): Promise<NativeAnalysis>;
  cancel(jobId: string): void;
}

// `null` on Android and web, so importing the package never crashes there.
export default requireOptionalNativeModule<ExpoSensitiveContentNativeModule>(
  'ExpoSensitiveContent'
);
