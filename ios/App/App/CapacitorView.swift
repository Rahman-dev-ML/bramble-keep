import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        BrambleBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

// Registers Bramble Keep's own small native plugin (iCloud save backup).
class BrambleBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(CloudSavePlugin())
    }
}

// Keeps a copy of the save in iCloud key-value storage, so progress survives a
// reinstall or a new iPhone. It only syncs once the iCloud capability is turned on
// (see README, "Cloud save"); without it, the calls do nothing harmful.
@objc(CloudSavePlugin)
public class CloudSavePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CloudSavePlugin"
    public let jsName = "CloudSave"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise)
    ]

    @objc func get(_ call: CAPPluginCall) {
        guard let key = call.getString("key") else {
            call.reject("Must provide a key")
            return
        }
        let store = NSUbiquitousKeyValueStore.default
        store.synchronize()
        call.resolve([
            "value": store.string(forKey: key) as Any
        ])
    }

    @objc func set(_ call: CAPPluginCall) {
        guard let key = call.getString("key") else {
            call.reject("Must provide a key")
            return
        }
        let store = NSUbiquitousKeyValueStore.default
        store.set(call.getString("value", ""), forKey: key)
        store.synchronize()
        call.resolve()
    }
}
