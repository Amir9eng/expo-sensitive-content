import Foundation

/// Turns a JS URI into a file on disk. Apple's analyzer only reads local files.
enum MediaFiles {
  /// A local file, plus what to do when done with it (delete a download, or nothing).
  struct Local: Sendable {
    let url: URL
    let cleanup: @Sendable () -> Void
  }

  static func local(_ uri: String, allowDownload: Bool) async throws -> Local {
    guard let url = URL(string: uri), let scheme = url.scheme?.lowercased() else { throw InvalidUriException(uri) }
    switch scheme {
    case "file":
      guard FileManager.default.fileExists(atPath: url.path) else { throw FileNotFoundException(uri) }
      return Local(url: url, cleanup: {})
    case "http", "https" where allowDownload:
      return try await download(url, uri: uri)
    default:
      throw InvalidUriException(uri)
    }
  }

  /// Downloads to a temporary file. It keeps the extension, which helps Apple's decoder.
  private static func download(_ url: URL, uri: String) async throws -> Local {
    let (temporary, response) = try await URLSession.shared.download(from: url)
    if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
      try? FileManager.default.removeItem(at: temporary)
      throw DownloadFailedException(uri)
    }
    let ext = url.pathExtension.isEmpty ? "img" : url.pathExtension
    let file = FileManager.default.temporaryDirectory.appendingPathComponent("sca-\(UUID().uuidString).\(ext)")
    try FileManager.default.moveItem(at: temporary, to: file)
    return Local(url: file, cleanup: { try? FileManager.default.removeItem(at: file) })
  }
}
