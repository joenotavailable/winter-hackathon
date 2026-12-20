// Lazy-loaded only when creating a Motion Photo JPEG. Prefer stream copying
// to preserve quality and avoid re-encoding a short clip on the guest's phone.
import { BlobSource, BufferTarget, Conversion, Input, MP4, Mp4OutputFormat, Output, QTFF } from "mediabunny";

export async function motionVideo(movie) {
  const input = new Input({ formats: [QTFF, MP4], source: new BlobSource(movie) });
  try {
    const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
    const conversion = await Conversion.init({
      input,
      output,
      tracks: "primary",
      tags: {},
      showWarnings: false,
    });
    if (
      !conversion.isValid ||
      !conversion.utilizedTracks.some((track) => track.isVideoTrack()) ||
      ((await input.getPrimaryAudioTrack()) &&
        !conversion.utilizedTracks.some((track) => track.isAudioTrack()))
    ) {
      throw new Error("Unsupported media tracks");
    }
    await conversion.execute();
    return new Blob([output.target.buffer], { type: "video/mp4" });
  } catch {
    throw new Error("This video couldn’t be packaged as a Motion Photo. Choose Original to keep both files.");
  } finally {
    input.dispose();
  }
}
