import ExpoModulesCore

/// Options JS passes to `analyzeVideo`. A `Record` turns a JS object into a Swift struct.
struct VideoOptions: Record {
  @Field var jobId: String?
  @Field var reportProgress: Bool = false
}

public class ExpoSensitiveContentModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ExpoSensitiveContent")

    Events("onVideoProgress")

    Function("isAvailable") { () -> Bool in
      if #available(iOS 17.0, *) { return true }
      return false
    }

    AsyncFunction("getPolicy") { () throws -> String in
      guard #available(iOS 17.0, *) else { throw UnavailableException() }
      return Analysis.policy()
    }

    // The closures stay one line each: the work is in the methods below. Big closures inside `definition()` can
    // overwhelm Swift's type checker ("failed to produce diagnostic").
    AsyncFunction("analyzeImage") { (uri: String) async throws -> [String: Any] in
      guard #available(iOS 17.0, *) else { throw UnavailableException() }
      return try await self.analyzeImage(uri)
    }

    AsyncFunction("analyzeVideo") { (uri: String, options: VideoOptions) async throws -> [String: Any] in
      guard #available(iOS 17.0, *) else { throw UnavailableException() }
      return try await self.analyzeVideo(uri, options)
    }

    Function("cancel") { (jobId: String) in
      Jobs.cancel(jobId)
    }
  }

  @available(iOS 17.0, *)
  private func analyzeImage(_ uri: String) async throws -> [String: Any] {
    let result = try await Jobs.run(nil) { SendablePayload(value: try await Analysis.image(uri)) }
    return result.value
  }

  @available(iOS 17.0, *)
  private func analyzeVideo(_ uri: String, _ options: VideoOptions) async throws -> [String: Any] {
    let jobId = options.jobId
    var report: (@Sendable (Double) -> Void)? = nil
    if options.reportProgress, let jobId {
      // `[weak self]`: a progress update after the module is gone does nothing, instead of keeping it alive.
      report = { [weak self] fraction in
        self?.sendEvent("onVideoProgress", ["jobId": jobId, "fraction": fraction])
      }
    }
    let progress = report
    let result = try await Jobs.run(jobId) { SendablePayload(value: try await Analysis.video(uri, onProgress: progress)) }
    return result.value
  }
}

/// `[String: Any]` isn't `Sendable` (Any could be anything), so it can't leave a Task as is. The values we put in are
/// all Bools, Strings and arrays of Strings, so wrapping them is safe; `@unchecked` says "trust me" to the compiler.
struct SendablePayload: @unchecked Sendable {
  let value: [String: Any]
}
