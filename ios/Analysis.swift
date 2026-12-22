import Foundation
import SensitiveContentAnalysis

/// Calls Apple's analyzer and turns its answers into plain values for JS.
///
/// `@available(iOS 17.0, *)` on the whole type: the module checks `#available` once before calling in, and the
/// compiler then lets us use the framework freely here.
@available(iOS 17.0, *)
enum Analysis {
  /// "disabled" unless the user turned on Sensitive Content Warning (adults) or Communication Safety (children),
  /// and the app has the entitlement.
  static func policy() -> String {
    switch SCSensitivityAnalyzer().analysisPolicy {
    case .disabled: return "disabled"
    case .simpleInterventions: return "simpleInterventions"
    case .descriptiveInterventions: return "descriptiveInterventions"
    @unknown default: return "disabled"
    }
  }

  static func image(_ uri: String) async throws -> [String: Any] {
    let file = try await MediaFiles.local(uri, allowDownload: true)
    defer { file.cleanup() }
    let result = try await SCSensitivityAnalyzer().analyzeImage(at: file.url)
    return payload(result)
  }

  /// `onProgress` gets 0…1. Apple's handler reports progress through a Foundation `Progress`, which we watch with
  /// key-value observing (KVO): the old Objective-C way to listen for a property change.
  static func video(_ uri: String, onProgress: (@Sendable (Double) -> Void)?) async throws -> [String: Any] {
    let file = try await MediaFiles.local(uri, allowDownload: false)
    let handler = SCSensitivityAnalyzer().videoAnalysis(forFileAt: file.url)

    let observation = onProgress.map { report in
      // Send at most ~20 updates, not one per frame.
      let last = Last()
      return handler.progress.observe(\.fractionCompleted, options: [.new]) { progress, _ in
        let fraction = progress.fractionCompleted
        if last.advance(to: fraction) { report(fraction) }
      }
    }
    defer { observation?.invalidate() }

    // When JS cancels, stop Apple's work too, not only our task.
    let result = try await withTaskCancellationHandler {
      try await handler.hasSensitiveContent()
    } onCancel: {
      handler.progress.cancel()
    }
    return payload(result)
  }

  /// `[String: Any]` is what Expo sends to JS as an object. Newer fields are only added on the iOS that has them.
  static func payload(_ result: SCSensitivityAnalysis) -> [String: Any] {
    var dict: [String: Any] = ["isSensitive": result.isSensitive]
    if #available(iOS 26.0, *) {
      dict["shouldIndicateSensitivity"] = result.shouldIndicateSensitivity
      dict["shouldInterruptVideo"] = result.shouldInterruptVideo
      dict["shouldMuteAudio"] = result.shouldMuteAudio
    }
    if #available(iOS 27.0, *) {
      dict["detectedTypes"] = result.detectedTypes.map(typeName).sorted()
    }
    return dict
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

/// Remembers the last reported progress step. A class, so the KVO closure can change it; the lock makes that safe,
/// because KVO may call from any thread.
private final class Last: @unchecked Sendable {
  private let lock = NSLock()
  private var step = -1

  func advance(to fraction: Double) -> Bool {
    let next = Int(fraction * 20)
    lock.lock()
    defer { lock.unlock() }
    guard next > step else { return false }
    step = next
    return true
  }
}
