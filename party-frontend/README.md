# Confetti

React + Vite frontend for the WinterHacks party and photo service.

## Local development

Run `npm install`, copy `.env.example` to `.env` if needed and set
`VITE_API_URL` to the backend stack's API URL. Run `npm run dev` and open
[the quick creator](http://localhost:5173/) or [Design studio](http://localhost:5173/studio).
Restart Vite after changing the environment file.

For a phone demo, open Vite's Network URL on the same Wi-Fi **before**
creating the party. Guest links use the current origin. Host access is saved
in that browser's local storage for that origin. A localhost link only works
on the computer that runs Vite.

Vite forwards development requests under `/api/parties` to the configured
service. Production builds call the API directly. The API needs PUT enabled in
CORS for host edits. Photo uploads use signed S3 URLs in either mode.

## Demo

1. Create a party at `/` with a theme and preview, or start at `/studio`. **Create invite** opens an unsaved draft. Only **Save & share invite** writes a new party and opens the guest link.
   Opening Design studio from a partially filled quick invite carries its
   details over. Studio edits apply to the party after saving.
2. Drag artwork onto the studio canvas or tap a sticker to add it. Drag
   corners to resize, edge handles to stretch and the rotation handle to
   turn. Double-click text to edit. The toolbar controls layering,
   duplication and removal. Preview offers PNG export. Undo and redo
   are scoped to the current session.
3. Share the invite from the host editor. Guests can RSVP and change their
   response in the same browser. My parties and Guests use the host access
   returned once at creation. Anyone with the guest link can see the party
   and use its album, regardless of RSVP.
4. Open Photo dump to upload photos, browse similar shots or swipe left to
   skip and right to keep. Picks stay in this browser and never delete a
   shared photo. Choose Original, High quality or Save space for one photo
   or a ZIP. Real album ZIPs prepare on the server, show progress, and provide
   a direct download link. The limit is 500 photos / 1 GiB of originals per
   export. Demo ZIPs and Motion Photo conversion still use browser memory.
5. For Live Photos, select the unmodified matching HEIC/JPEG and MOV together
   with the same base filename. The files keep their original metadata.
   Play Live uses the browser's video decoder. See [saving to Photos](#saving-to-photos)
   for sharing and download formats.
6. Open **Photo dump** at `/photos` to see received invites and hosted events.
   This browser remembers invite and album links after successful visits,
   including earlier RSVP and photo-pick records. A link that has never been
   opened cannot be discovered without an account or delivery service.
   Hosts opening their own link return to the editor. Use a separate
   browser profile to test the guest flow. Collage navigation is paused.

## Studio tools and artwork

Use **Elements** to search for a sticker or filter by theme. Drag onto the canvas
or tap a sticker. In **Draw**, pick a shape or use the toolbar for freehand pen
strokes, lines and arrows. Tap to place a default shape or drag to size it.
Shift constrains shapes and snaps lines to 45-degree increments. Select a
drawing to adjust its colors, stroke width, dashes or opacity. The eraser
removes whole drawings and leaves text and stickers in place. Press Escape
to return to selection mode.

The 108 additional illustrations in public/stickers are from
[Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji),
distributed via @iconify-json/fluent-emoji-flat 1.2.6 with the
[MIT license](public/stickers/LICENSE.txt). The studio saves these as
root-relative paths, so keep the SVG filenames stable for existing invites.
The original stickers are embedded in the design.

## Storage and checks

The studio stores Fabric JSON in `canvasState.design` as a string to
preserve fractional coordinates. The renderer also reads older Fabric
objects. Only new parties get an album cutoff, ten days after the scheduled event
instant. Times are entered locally and sent as UTC. The API returns
`photoExpiresAt` in Unix seconds. Old parties have no cutoff. Uploads use
three concurrent shot workers, each sending the MOV first for a Live Photo.
Only the failed shots are retried. A new backend build is needed for the
regional upload URL and retention changes.

Run `npm test` for drawing, asset, gesture, and media export tests and `npm run build` for the
production bundle. Run `sam validate --lint --region us-east-1` from
`../image-dump-service` to validate the SAM template locally.

## Sample album and festivals

Open [Photo dump](http://localhost:5173/demo) or go directly to
[Swipe to pick](http://localhost:5173/demo?swipe). The demo uses 27 bundled
[Unsplash photos](public/demo/credits.txt) under the
[Unsplash license](https://unsplash.com/license). Similar shots are grouped
by subject for testing. No API or AWS account is needed for the demo.

The [simulated Live Photo](http://localhost:5173/demo?live) adds a disco ball
JPEG and a short MOV to the samples. It demonstrates motion playback and paired
ZIP export without native Apple pairing metadata. You can also try a matching
image and MOV in the demo when the browser can decode the still. Real party
uploads use the server to generate HEIC previews.

Swipe right to keep and left to skip with one or two fingers. Horizontal
trackpad scrolling moves the photo in the system scroll direction. The arrow
keys do the same thing.
Undo restores the previous pick status. Sample picks persist locally.
Images added to the demo stay in this tab until you reload or navigate away.
The real party album still uses the party API and presigned storage.

Choose **All themes** in the quick creator or search **Templates** in the
studio to browse festival, holiday and meal designs. In the studio, filter
**Elements** by **Festivals** to reuse their illustrations independently.

The sun/moon control switches light and dark mode. The initial setting follows the browser preference, then the app remembers a manual choice on this device.

## Saving to Photos

Open [the simulated Live Photo](http://localhost:5173/demo?live) and choose **Save**, or select several photos in the gallery and open **Save picks** on iPhone or **Download picks** on desktop. The disco ball demonstrates motion and file exports. It does not carry Apple's Live Photo identifiers.

| Goal | Choice | What happens |
| --- | --- | --- |
| Save stills or videos through a phone share sheet | Prepare to share, then Open share sheet or Share all files | Individual files are passed to the system. Choose Save Image or Save Video when offered. |
| Save without Web Share | Open individually | Touch and hold a photo to look for the system photo-saving action. File downloads remain available. |
| Keep a genuine Live Photo | Original → Original photo + video | Both originals are preserved. Use [Confetti Save](../party-ios/README.md) to request a single Photos asset on iOS. |
| Keep only the clip | Original → Video only | The MOV can be shared or downloaded alone. |
| Make a smaller still | High quality or Save space → Still only | A JPEG, up to 2048 or 1080 pixels on its longest edge. |
| Keep motion in one JPEG | High quality or Save space → Motion Photo JPEG | A resized still, XMP and an embedded MP4. Only compatible readers play it. |

### Platform limits

The [Web Share API](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share) requires a secure context, and the browser determines which files and actions are supported. Localhost works on the development machine. An HTTP LAN address on a phone typically needs to be replaced with a trusted HTTPS origin. The app prepares files before a fresh tap because [WebKit requires transient user activation](https://webkit.org/blog/13862/the-user-activation-api/). Closing the share sheet isn't proof of a gallery save. Safari has had [versions where Save Image was missing](https://bugs.webkit.org/show_bug.cgi?id=255544).

For iPhone batch saves on HTTPS, choose **Select all → Save picks → Prepare photos → Share photos**. In the system sheet, choose **Save N Images** when available. The website passes the selected files together in a single image-only Web Share request. When the album includes Live Photos, the batch defaults to their stills. Select Original photo + video for separate originals instead. A [WebKit fix](https://bugs.webkit.org/show_bug.cgi?id=255641) restored the multi-image save action, but the [Web Share standard](https://www.w3.org/TR/web-share/) leaves available actions up to the device. If Safari rejects the selection, try a smaller group or select High quality to convert to JPEG.

The original still and movie have [matching Apple metadata](https://developer.apple.com/documentation/avfoundation/avcapturephotosettings/livephotomoviemetadata). The web app groups exported files by filename and preserves the bytes. It cannot recreate missing Apple metadata or write to PhotoKit directly.

[Motion Photo JPEG](https://developer.android.com/media/platform/motion-photo-format) uses a different format. Mediabunny locally repackages the clip as MP4 and the app appends it after the JPEG, with an XMP directory containing its length. The size setting resizes the still, so a motion export can be much larger than a plain JPEG. Download the .MP.jpg directly when keeping motion matters. Share targets and editors may strip the video. A Google-style Motion Photo is not an Apple Live Photo.

The bundled sample was checked with ExifTool and FFmpeg. Tests exercised the share handoff using a simulated system share sheet and confirmed the extracted three-second clip decodes. Native Photos import and device gallery recognition still require on-device validation.
