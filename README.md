# expo-sensitive-content

Check photos and videos for nudity **on the device**, before your app shows them. Built on Apple's [Sensitive Content Analysis](https://developer.apple.com/documentation/sensitivecontentanalysis) framework, the same one Messages and AirDrop use to blur unwanted pictures.

<p align="center">
  <img src="https://raw.githubusercontent.com/Amir9eng/expo-sensitive-content/main/docs/safe-inbox.png" width="260" alt="The example app: a cat picture marked not sensitive, and Apple's test image blurred with 'This may contain nudity' and a Show button" />
  <br>
  <sub>The example app on iOS 27, with Apple's test image (a harmless QR code) flagged as <code>sexuallyExplicit</code>.</sub>
</p>

```ts
import * as Sensitive from 'expo-sensitive-content';

const policy = await Sensitive.getPolicy(); // 'disabled' | 'simpleInterventions' | 'descriptiveInterventions'

const { isSensitive } = await Sensitive.analyzeImage(photo.uri);
if (isSensitive) showBlurred(photo, { forChild: policy === 'descriptiveInterventions' });
```

- **Private**: the check runs on the iPhone. Nothing is sent anywhere, and Apple asks that you don't send the result anywhere either.
- **The user decides**: checks only run when the user (or a parent, through Screen Time) turned them on. Your app follows that setting.
- **Images and videos**: `file://` or `https://` images, and video files with progress and cancel.
- **iOS 27** also says *what* was found: nudity or graphic violence.

| Platform | Supported |
|---|---|
| iOS 17+ | ✅ |
| iOS 26+ | ✅ plus Apple's advice: indicate, interrupt video, mute audio |
| iOS 27+ | ✅ plus `detectedTypes`: `sexuallyExplicit`, `goreOrViolence` |
| iOS 16.4, Android, web | ❌ `isAvailable()` is `false`, `getPolicy()` is `'disabled'`, checks reject with `ERR_UNAVAILABLE` |

Needs **Expo SDK 59 or later** (the module uses Expo's Modules API 2.0). On SDK 58, install version 0.1.x: `npx expo install expo-sensitive-content@0.1`.

Needs a [development build](https://docs.expo.dev/develop/development-builds/introduction/); it doesn't work in Expo Go.

## Who decides: the user, not the app

Apple only checks content when one of these is on:

- **Sensitive Content Warning** (Settings › Privacy & Security), which adults turn on for themselves. `getPolicy()` returns `'simpleInterventions'`: keep the warning short, with a Show button.
- **Communication Safety** (Screen Time), which parents turn on for a child. `getPolicy()` returns `'descriptiveInterventions'`: explain more, in simple words, and point to help.

Otherwise the policy is `'disabled'` and every check says "not sensitive". That's on purpose: the framework is for **protecting the person holding the phone**, not for moderating or reporting on them.

## Installation

```bash
npx expo install expo-sensitive-content
```

Add the config plugin. It adds the `com.apple.developer.sensitivecontentanalysis.client` entitlement, without which Apple never reports anything as sensitive:

```json
{ "expo": { "plugins": ["expo-sensitive-content"] } }
```

Then `npx expo prebuild` and build. **The entitlement needs a paid Apple Developer Program team**; it isn't available to free (Personal Team) or Enterprise accounts.

## API

### `getPolicy(): Promise<'disabled' | 'simpleInterventions' | 'descriptiveInterventions'>`

What the user asked for. Read it again when your app returns to the foreground: it can change in Settings while your app runs.

### `analyzeImage(uri: string): Promise<SensitivityAnalysis>`

`file://` (from expo-image-picker, the camera, a download) or `https://` (downloaded to a temporary file, checked, then deleted).

### `analyzeVideo(uri: string, options?): Promise<SensitivityAnalysis>`

`file://` only. Options:

- `onProgress(fraction)`: 0…1, about 20 calls in all.
- `signal`: an `AbortSignal`. Aborting rejects at once with `ERR_CANCELLED` and stops Apple's work.

### `SensitivityAnalysis`

```ts
{
  isSensitive: boolean;
  detectedTypes?: ('sexuallyExplicit' | 'goreOrViolence')[]; // iOS 27+
  shouldIndicateSensitivity?: boolean; // iOS 26+
  shouldInterruptVideo?: boolean;      // iOS 26+
  shouldMuteAudio?: boolean;           // iOS 26+
}
```

### `isAvailable(): boolean`

`true` on iOS 17 and later.

### Errors

| Code | When |
|---|---|
| `ERR_UNAVAILABLE` | iOS 16.4, Android or web |
| `ERR_INVALID_URI` | Not `file://` (or `https://` for images) |
| `ERR_FILE_NOT_FOUND` | No file at that `file://` URI |
| `ERR_DOWNLOAD_FAILED` | The `https://` image couldn't be downloaded |
| `ERR_ANALYSIS_FAILED` | Apple's analyzer failed; the message says why |
| `ERR_CANCELLED` | You aborted the video check |

## Designing the warning

Apple leaves the UI to you. What Messages does, and what Apple suggests:

- **Don't show it until the person decides.** Blur it, or show a placeholder.
- **Adults** (`simpleInterventions`): one line and a Show button.
- **Children** (`descriptiveInterventions`): say it isn't their fault, that they don't have to look, and offer help. Use the full view.
- **Never send** whether something was flagged off the device.

## Testing without real content

Apple provides harmless test files (a QR code [image](https://developer.apple.com/sample-code/web/qr-sca.jpg) and [video](https://developer.apple.com/sample-code/web/qr-sca.mov)) that the framework flags as sensitive once a test profile is installed. See [Testing your app's response to sensitive media](https://developer.apple.com/documentation/sensitivecontentanalysis/testing-your-app-s-response-to-sensitive-media):

1. Turn on Settings › Privacy & Security › Sensitive Content Warning.
2. Install Apple's `SensitiveContentAnalysis.mobileconfig` (needs a paid developer account to download), then restart.
3. Check the test image or video.

Remove the profile when you're done.

## Example app

**Safe Inbox**: a pretend chat where every picture is checked before it's shown. It includes Apple's test image and video.

```bash
git clone https://github.com/Amir9eng/expo-sensitive-content && cd expo-sensitive-content
npm install && cd example && npm install
npx expo run:ios --device
```

Set `ios.appleTeamId` in `example/app.json` to your own paid team first.

## How it works

See [HOW_IT_WORKS.md](./HOW_IT_WORKS.md).

## License

MIT
