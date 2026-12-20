import SwiftUI
import UniformTypeIdentifiers

struct SaveView: View {
    var providers: [NSItemProvider]?
    var finish: (() -> Void)?
    @State private var batch: PhotoImport?
    @State private var busy = false
    @State private var choosing = false
    @State private var message: String?
    @State private var folder: URL?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                HStack {
                    Image(systemName: "livephoto").font(.largeTitle).foregroundStyle(.indigo)
                    Spacer()
                    if let finish { Button("Close", action: finish).disabled(busy) }
                }
                Text("Confetti Save").font(.largeTitle.bold())
                Text("Save to your Photos library").font(.title2.bold())
                if providers == nil {
                    Text("In Confetti, open a Live Photo and choose Original → Prepare to share → Share all files. Pick Confetti Save from the share sheet.")
                    Text("You can also choose the original still and MOV together from Files, or import a selection of photos or videos.")
                }
                if let message {
                    Text(message).padding().frame(maxWidth: .infinity, alignment: .leading)
                        .background(.indigo.opacity(0.12), in: RoundedRectangle(cornerRadius: 16))
                }
                if busy {
                    ProgressView("Preparing photos…")
                } else if let batch {
                    Text(batch.isPair ? "One photo and one video. Photos will check that they form a Live Photo." : "Ready to add to Photos.")
                    Button { Task { await save(batch) } } label: {
                        Text(batch.label).frame(maxWidth: .infinity)
                    }.buttonStyle(.borderedProminent).controlSize(.large)
                }
                if providers == nil {
                    Button("Choose files") { choosing = true }
                        .buttonStyle(.bordered).controlSize(.large).disabled(busy)
                }
                Text("Only the files you choose are used. Confetti Save requests add-only access and doesn’t upload your files.")
                    .foregroundStyle(.secondary).font(.footnote)
            }.frame(maxWidth: 480).padding(26)
        }
        .tint(.indigo)
        .fileImporter(isPresented: $choosing, allowedContentTypes: [.image, .movie],
                      allowsMultipleSelection: true) { result in
            do {
                batch = try PhotoImport(result.get())
                message = nil
            } catch {
                batch = nil
                message = error.localizedDescription
            }
        }
        .task {
            guard let providers, folder == nil else { return }
            busy = true
            defer { busy = false }
            do {
                let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
                try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
                folder = dir
                var urls = [URL]()
                for provider in providers {
                    urls.append(try await Self.copyFile(provider, to: dir))
                }
                batch = try PhotoImport(urls)
            } catch { message = error.localizedDescription }
        }
        .onDisappear { clearCopies() }
    }

    private func clearCopies() {
        if let folder { try? FileManager.default.removeItem(at: folder) }
        folder = nil
    }

    @MainActor private func save(_ item: PhotoImport) async {
        busy = true
        defer { busy = false }
        let accessed = (item.pictures + item.movies).filter { $0.startAccessingSecurityScopedResource() }
        defer { accessed.forEach { $0.stopAccessingSecurityScopedResource() } }
        do {
            try await item.save()
            message = item.isPair ? "Live Photo saved." : "Saved to Photos."
            batch = nil
            clearCopies()
        } catch { message = error.localizedDescription }
    }

    private static func copyFile(_ provider: NSItemProvider, to dir: URL) async throws -> URL {
        guard let id = provider.registeredTypeIdentifiers.first(where: { id in
            guard let type = UTType(id) else { return false }
            return type.conforms(to: .image) || type.conforms(to: .movie)
        }) else { throw ImportIssue.unsupported }

        return try await withCheckedThrowingContinuation { continuation in
            // Provider URLs expire as soon as this completion handler returns.
            provider.loadFileRepresentation(forTypeIdentifier: id) { url, error in
                do {
                    guard let url else { throw error ?? ImportIssue.unsupported }
                    let ext = url.pathExtension.isEmpty ? UTType(id)?.preferredFilenameExtension ?? "" : url.pathExtension
                    let destination = dir.appendingPathComponent(UUID().uuidString).appendingPathExtension(ext)
                    try FileManager.default.copyItem(at: url, to: destination)
                    continuation.resume(returning: destination)
                } catch { continuation.resume(throwing: error) }
            }
        }
    }
}
