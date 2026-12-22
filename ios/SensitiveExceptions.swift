import ExpoModulesCore

// JS `error.code` comes from the class name: CancelledException → "ERR_CANCELLED".

final class UnavailableException: Exception, @unchecked Sendable {
  override var reason: String { "Sensitive Content Analysis needs iOS 17 or later." }
}

final class CancelledException: Exception, @unchecked Sendable {
  override var reason: String { "The work was cancelled." }
}

final class InvalidUriException: GenericException<String>, @unchecked Sendable {
  override var reason: String {
    "Can't read '\(param)'. Use a file:// URI (expo-image-picker gives you one), or https:// for an image."
  }
}

final class FileNotFoundException: GenericException<String>, @unchecked Sendable {
  override var reason: String { "There's no file at '\(param)'." }
}

final class DownloadFailedException: GenericException<String>, @unchecked Sendable {
  override var reason: String { "Couldn't download '\(param)'." }
}

/// Anything Apple's analyzer throws, with its message kept.
final class AnalysisFailedException: GenericException<String>, @unchecked Sendable {
  override var reason: String { "The analysis failed: \(param)" }
}
