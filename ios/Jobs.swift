import ExpoModulesCore
import os

/// Long work that JS can stop. JS gives each call an id; `AbortController.abort()` in JS calls `cancel(id)` here.
/// The same pattern as expo-media-intelligence.
///
/// Swift cancelling is cooperative: `task.cancel()` only raises a flag. The video analysis also stops Apple's
/// `Progress`, so it ends quickly.
enum Jobs {
  private struct State {
    var running: [String: @Sendable () -> Void] = [:]
    var cancelledEarly: Set<String> = []  // JS aborted before the work had started here
  }

  private static let state = OSAllocatedUnfairLock(initialState: State())

  static func run<T: Sendable>(_ id: String?, _ work: @escaping @Sendable () async throws -> T) async throws -> T {
    let task = Task { try await work() }

    if let id {
      let alreadyCancelled = state.withLock { state in
        if state.cancelledEarly.remove(id) != nil { return true }
        state.running[id] = { task.cancel() }
        return false
      }
      if alreadyCancelled { task.cancel() }
    }
    defer {
      if let id { _ = state.withLock { $0.running.removeValue(forKey: id) } }
    }

    do {
      let value = try await withTaskCancellationHandler {
        try await task.value
      } onCancel: {
        task.cancel()
      }
      // Apple may finish anyway if the cancel came late. The caller asked to stop, so the result is dropped.
      if task.isCancelled { throw CancelledException() }
      return value
    } catch let error as CancelledException {
      throw error
    } catch let error as Exception {
      throw error  // already one of ours, with a clear code
    } catch {
      if task.isCancelled { throw CancelledException() }
      throw AnalysisFailedException(error.localizedDescription)
    }
  }

  static func cancel(_ id: String) {
    let stop = state.withLock { state -> (@Sendable () -> Void)? in
      if let stop = state.running.removeValue(forKey: id) { return stop }
      state.cancelledEarly.insert(id)
      return nil
    }
    stop?()
  }
}
