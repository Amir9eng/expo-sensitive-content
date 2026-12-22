# How expo-sensitive-content works

Notes for reading the Swift code in `ios/`, with JS equivalents where they help.

## 1. The big picture

```
JS: analyzeImage(uri) ──▶ ExpoSensitiveContentModule ──▶ MediaFiles.local(uri)   (download https:// to a temp file)
                                                     └──▶ Analysis.image(url) ──▶ SCSensitivityAnalyzer
                                                                                        │
JS ◀── { isSensitive, detectedTypes?, should…? } ◀── Analysis.payload(result) ◀────────┘
```

Apple's framework is small: one analyzer, one policy, one result. Most of the work here is around it: files, cancelling, progress, and fields that only exist on newer iOS.

## 2. The policy is the user's choice (`Analysis.swift`)

```swift
SCSensitivityAnalyzer().analysisPolicy   // .disabled, .simpleInterventions, .descriptiveInterventions
```

Apple only checks content when the person (Sensitive Content Warning) or their parent (Communication Safety) asked for it. When it's `.disabled`, every check returns "not sensitive". The app can't switch it on, and that's the point: it protects the person holding the phone.

## 3. Three iOS versions in one module: `@available` and `#available`

| What | iOS |
|---|---|
| The framework, `isSensitive` | 17 |
| `shouldIndicateSensitivity`, `shouldInterruptVideo`, `shouldMuteAudio` | 26 |
| `detectedTypes` | 27 |

- `@available(iOS 17.0, *)` on `enum Analysis` says "everything in here needs iOS 17". The compiler then lets that code use the framework freely.
- The module checks once, at the door: `guard #available(iOS 17.0, *) else { throw UnavailableException() }`.
- Inside, newer fields are added only where they exist:

```swift
if #available(iOS 27.0, *) {
  dict["detectedTypes"] = result.detectedTypes.map(typeName).sorted()
}
```

JS equivalent: `if ('detectedTypes' in result)`, except Swift checks it at compile time.

The podspec **weak-links** the framework (`s.weak_frameworks`), so an app built with this module still starts on iOS 16.4, where the framework doesn't exist.

## 4. The entitlement, added by a config plugin (`app.plugin.js`)

Without `com.apple.developer.sensitivecontentanalysis.client`, Apple's analyzer never says "sensitive". No error, just `false`. So the plugin adds it during `expo prebuild`:

```js
withEntitlementsPlist(config, (cfg) => {
  cfg.modResults['com.apple.developer.sensitivecontentanalysis.client'] = ['analysis'];
  return cfg;
});
```

Check a built app with `codesign -d --entitlements - --xml MyApp.app`.

## 5. Progress with KVO (`Analysis.video`)

Apple's video handler reports progress through a Foundation `Progress` object, an older API than `async`/`await`. To listen, we use **key-value observing (KVO)**:

```swift
let observation = handler.progress.observe(\.fractionCompleted) { progress, _ in
  report(progress.fractionCompleted)
}
defer { observation.invalidate() }
```

- `\.fractionCompleted` is a **key path**: a typed reference to a property, like `'fractionCompleted' as keyof Progress` in TS.
- KVO can call from any thread, so the small `Last` class that throttles updates (about 20 in all) uses a lock.
- JS equivalent: `progress.addEventListener('change', …)` plus a throttle.

## 6. Cancelling: two levels (`Jobs.swift`, `Analysis.video`)

JS `AbortController.abort()` → `cancel(jobId)` → `Jobs` cancels the Swift `Task` (the same pattern as expo-media-intelligence).

But a cancelled `Task` only raises a flag. Apple's video work keeps going unless we also stop its `Progress`:

```swift
try await withTaskCancellationHandler {
  try await handler.hasSensitiveContent()
} onCancel: {
  handler.progress.cancel()
}
```

`withTaskCancellationHandler` is "run this, and if the task is cancelled meanwhile, also run that", like `signal.addEventListener('abort', …)` around a `fetch`.

## 7. `[String: Any]` across a Task: `@unchecked Sendable`

The result goes back to JS as `[String: Any]`. Swift won't let that leave a `Task`, because `Any` could be anything, including something unsafe to share between threads. We know it only holds Bools, Strings and arrays of Strings, so we wrap it:

```swift
struct SendablePayload: @unchecked Sendable { let value: [String: Any] }
```

`@unchecked` means "I checked this myself". Use it only when you really have.

## 8. Keep closures in `definition()` small

The first version put the video logic straight inside `AsyncFunction("analyzeVideo") { … }`. Swift's type checker gave up: *"failed to produce diagnostic for expression; please submit a bug report"*, with no hint where. `definition()` is one huge expression built by a result builder, so a complex closure inside it can be too much to type-check.

The fix: one-line closures that call normal methods (`self.analyzeVideo(uri, options)`). The errors become readable again too.

## 9. Pitfalls this module avoids

| Pitfall | What happens | Fix here |
|---|---|---|
| Missing entitlement | Everything is "not sensitive", no error | Config plugin; check with `codesign` |
| Testing with real content | Storing and showing nudity on a dev phone | Apple's QR test image and video, with the test profile |
| Free developer account | The entitlement isn't available | README says it needs a paid team |
| Remote images | Apple only reads local files | `https://` downloaded to a temp file, deleted after |
| Cancel only flags the Task | Apple's video work keeps running | `handler.progress.cancel()` in `onCancel` |
| Policy read once at launch | The user changes it in Settings | The example re-reads it when the app becomes active |
| Sending results off the device | Against Apple's rules and the user's trust | README says so |
