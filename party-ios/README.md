# Confetti Save for iPhone

This optional host app and share extension add files to Photos with the user's permission. The app has no network client. It uses add-only Photos access and does not browse the library.

## Running it

1. Open [ConfettiSave.xcodeproj](ConfettiSave.xcodeproj) in Xcode on a Mac. Select the ConfettiSave scheme and connect an iPhone running iOS 16 or later.
2. In Signing & Capabilities, choose your development team for both targets. If you need different identifiers, give the extension the app’s identifier followed by `.share`.
3. Run the app on the phone. This also installs the share extension. If needed, enable **Confetti Save** under More in the share sheet.
4. For web file sharing, use a trusted HTTPS origin on the phone. A Vite session at an HTTP LAN address may only offer individual previews or downloads.

## What to test on an iPhone

Start with a real Live Photo exported as an [unmodified original](https://support.apple.com/guide/photos/export-photos-videos-slideshows-and-memories-pht6e157c5f/mac). Both the still and the MOV must carry matching Apple metadata. Preserve the original files for testing.

1. Select both files together in the party uploader. Open the resulting Live Photo, then choose **Save → Original → Original photo + video → Prepare to share → Share all files**.
2. Choose **Confetti Save → Save Live Photo**. Allow additions when prompted. Check that Photos displays a single Live Photo with motion. If the share sheet does not offer the pair, choose the two originals together in the host app’s file picker.
3. Test a batch of ordinary photos, a single MOV, and denying Photos access. Only an explicit save action should add anything. A mixed batch with multiple Live Photos is unsupported. Share one pair at a time.
4. Negative case — the demo disco ball is simulated. Its files are a JPEG and a video with no Apple pairing metadata. It is intended to demonstrate web playback and ZIP preservation. Do not use it as a positive native import test.

The app checks a pair with [PHLivePhoto](https://developer.apple.com/documentation/photos/phlivephoto) and submits a single [PhotoKit creation request](https://developer.apple.com/documentation/avfoundation/capturing-and-saving-live-photos) with a photo and a paired video. A failed validation does not trigger a fallback that saves unrelated items. Import goes to the Photos library. A named album is outside this app’s add-only workflow.

## Local build verification

The project was compiled with signing disabled. It has not been installed or verified on a physical iPhone.

```sh
xcodebuild -project ConfettiSave.xcodeproj -scheme ConfettiSave \
  -destination 'generic/platform=iOS' CODE_SIGNING_ALLOWED=NO build
```
