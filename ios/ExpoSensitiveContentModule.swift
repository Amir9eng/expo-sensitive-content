import ExpoModulesCore

// Modules API 2.0: each JS function is a normal method marked `@JS`; `@ExpoModule` binds them.
// The argument is the name JS uses in requireOptionalNativeModule('ExpoSensitiveContent'). Without it, the name
// would be the class name, and JS would quietly not find the module.
//
// `: Module` is still needed here: `@Event` sends through the event dispatcher that `Module` provides. A module
// without events or lifecycle hooks can leave the superclass out.
@ExpoModule("ExpoSensitiveContent")
public final class ExpoSensitiveContentModule: Module {
  // Calling this property sends the event to JS. `@Event` strips a leading "on" from the property name by default
  // (`videoProgress`), so the name is given here to keep the one JS listens for.
  @Event("onVideoProgress")
  var onVideoProgress: (VideoProgress) -> Void

  @JS
  func isAvailable() -> Bool {
    if #available(iOS 17.0, *) { return true }
    return false
  }

  // `async` so JS gets a Promise, as before.
  @JS
  func getPolicy() async throws -> String {
    guard #available(iOS 17.0, *) else { throw UnavailableException() }
    return Analysis.policy()
  }

  @JS
  func analyzeImage(uri: String) async throws -> AnalysisResult {
    guard #available(iOS 17.0, *) else { throw UnavailableException() }
    return try await Jobs.run(nil) { try await Analysis.image(uri) }
  }

  @JS
  func analyzeVideo(uri: String, options: VideoOptions) async throws -> AnalysisResult {
    guard #available(iOS 17.0, *) else { throw UnavailableException() }
    let jobId = options.jobId
    var report: (@Sendable (Double) -> Void)? = nil
    if options.reportProgress, let jobId {
      // `[weak self]`: a progress update after the module is gone does nothing, instead of keeping it alive.
      report = { [weak self] fraction in
        self?.onVideoProgress(VideoProgress(jobId: jobId, fraction: fraction))
      }
    }
    let progress = report
    return try await Jobs.run(jobId) { try await Analysis.video(uri, onProgress: progress) }
  }

  @JS
  func cancel(jobId: String) {
    Jobs.cancel(jobId)
  }
}
