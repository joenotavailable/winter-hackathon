import Photos
import UniformTypeIdentifiers

enum ImportIssue: LocalizedError {
    case unsupported, mixed, invalidPair, denied

    var errorDescription: String? {
        switch self {
        case .unsupported: return "Choose images or videos. For a Live Photo, select both original files."
        case .mixed: return "Share one Live Photo at a time, or select only stills or only videos."
        case .invalidPair: return "Photos couldn’t recognize these as a Live Photo. Choose an original Apple still and its matching MOV. A simulated pair or compressed copy won’t work."
        case .denied: return "Allow Confetti Save to add photos in Settings, then try again."
        }
    }
}

// Work only with explicitly shared files. Never fetch from the user's library.
struct PhotoImport {
    let pictures: [URL]
    let movies: [URL]
    var isPair: Bool { !pictures.isEmpty && !movies.isEmpty }

    init(_ files: [URL]) throws {
        pictures = files.filter { UTType(filenameExtension: $0.pathExtension)?.conforms(to: .image) == true }
        movies = files.filter { UTType(filenameExtension: $0.pathExtension)?.conforms(to: .movie) == true }
        guard !files.isEmpty, pictures.count + movies.count == files.count else { throw ImportIssue.unsupported }
        if isPair && files.count != 2 { throw ImportIssue.mixed }
    }

    var label: String {
        if isPair { return "Save Live Photo" }
        let count = pictures.count + movies.count
        let noun = pictures.isEmpty ? "video" : "photo"
        return "Save \(count) \(noun)\(count == 1 ? "" : "s")"
    }

    private func validatePair() async throws {
        let valid = await withCheckedContinuation { continuation in
            PHLivePhoto.request(withResourceFileURLs: pictures + movies, placeholderImage: nil,
                                targetSize: CGSize(width: 256, height: 256), contentMode: .aspectFit) { photo, info in
                if info[PHLivePhotoInfoIsDegradedKey] as? Bool == true { return }
                continuation.resume(returning: photo != nil && info[PHLivePhotoInfoErrorKey] == nil)
            }
        }
        guard valid else { throw ImportIssue.invalidPair }
    }

    func save() async throws {
        if isPair { try await validatePair() }
        let permission = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
        guard permission == .authorized || permission == .limited else { throw ImportIssue.denied }
        try await PHPhotoLibrary.shared().performChanges {
            if isPair {
                let request = PHAssetCreationRequest.forAsset()
                request.addResource(with: .photo, fileURL: pictures[0], options: nil)
                request.addResource(with: .pairedVideo, fileURL: movies[0], options: nil)
            } else {
                for file in pictures + movies {
                    let request = PHAssetCreationRequest.forAsset()
                    request.addResource(with: pictures.isEmpty ? .video : .photo, fileURL: file, options: nil)
                }
            }
        }
    }
}
