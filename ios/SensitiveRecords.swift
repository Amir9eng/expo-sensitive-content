import ExpoModulesCore
import SensitiveContentAnalysis

// Typed objects that cross to and from JS. With Modules API 2.0, `@Record` turns every stored `var` into a field.
// A property with no default is required, `= value` makes it optional, and `T?` can be `null`.
//
// A struct made only of Bools, Strings and arrays is automatically `Sendable` (safe to pass between threads), so a
// result can leave the analysis `Task` as it is. The old `[String: Any]` couldn't, and needed an `@unchecked` wrapper.

/// What `analyzeImage` and `analyzeVideo` resolve with. Fields an iOS version doesn't have stay `nil` (`null` in JS);
/// `src/index.ts` leaves them out of what the app sees.
@Record
struct AnalysisResult {
  var isSensitive: Bool = false
  var detectedTypes: [String]? = nil          // iOS 27
  var shouldIndicateSensitivity: Bool? = nil  // iOS 26
  var shouldInterruptVideo: Bool? = nil       // iOS 26
  var shouldMuteAudio: Bool? = nil            // iOS 26
}

@available(iOS 17.0, *)
extension AnalysisResult {
  /// Copies Apple's answer. Every field already has a value, so this only sets what this iOS provides.
  init(_ result: SCSensitivityAnalysis) {
    isSensitive = result.isSensitive
    if #available(iOS 26.0, *) {
      shouldIndicateSensitivity = result.shouldIndicateSensitivity
      shouldInterruptVideo = result.shouldInterruptVideo
      shouldMuteAudio = result.shouldMuteAudio
    }
    if #available(iOS 27.0, *) {
      detectedTypes = result.detectedTypes.map(Self.typeName).sorted()
    }
  }

  @available(iOS 27.0, *)
  private static func typeName(_ type: SCSensitivityAnalysis.ContentType) -> String {
    switch type {
    case .sexuallyExplicit: return "sexuallyExplicit"
    case .goreOrViolence: return "goreOrViolence"
    default: return type.rawValue  // a type added in a later iOS
    }
  }
}

/// Options JS passes to `analyzeVideo`.
@Record
struct VideoOptions {
  var jobId: String? = nil
  var reportProgress: Bool = false
}

/// The payload of the `onVideoProgress` event.
@Record
struct VideoProgress {
  var jobId: String
  var fraction: Double  // 0…1
}
