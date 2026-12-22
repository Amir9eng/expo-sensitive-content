# Changelog

## 0.1.0

First release.

- `getPolicy()`: whether checks are on, and whether for an adult (`simpleInterventions`) or a child (`descriptiveInterventions`).
- `analyzeImage(uri)` for `file://` and `https://` images.
- `analyzeVideo(uri, { onProgress, signal })` for video files, with progress and cancel.
- iOS 26+: Apple's advice flags. iOS 27+: `detectedTypes` (`sexuallyExplicit`, `goreOrViolence`).
- Config plugin for the `com.apple.developer.sensitivecontentanalysis.client` entitlement.
- Error codes: `ERR_UNAVAILABLE`, `ERR_INVALID_URI`, `ERR_FILE_NOT_FOUND`, `ERR_DOWNLOAD_FAILED`, `ERR_ANALYSIS_FAILED`, `ERR_CANCELLED`.
