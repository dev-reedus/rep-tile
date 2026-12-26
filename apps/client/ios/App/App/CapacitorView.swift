import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        DiaryBridgeController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

private final class DiaryBridgeController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(DiaryStorage())
        bridge?.registerPluginInstance(LiveRest())
    }
}

@objc(DiaryStorage)
private final class DiaryStorage: CAPPlugin, CAPBridgedPlugin {
    let identifier = "DiaryStorage"
    let jsName = "DiaryStorage"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "available", returnType: CAPPluginReturnPromise)]

    @objc func available(_ call: CAPPluginCall) {
        let home = URL(fileURLWithPath: NSHomeDirectory())
        guard let values = try? home.resourceValues(forKeys: [.volumeAvailableCapacityKey]),
              let bytes = values.volumeAvailableCapacity else {
            call.reject("Storage unavailable")
            return
        }
        call.resolve(["bytes": bytes])
    }
}
