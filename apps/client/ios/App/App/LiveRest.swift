import ActivityKit
import Capacitor
import Foundation

@objc(LiveRest)
final class LiveRest: CAPPlugin, CAPBridgedPlugin {
    let identifier = "LiveRest"
    let jsName = "LiveRest"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "sync", returnType: CAPPluginReturnPromise)]

    @objc func sync(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else {
            call.resolve()
            return
        }
        let end = Date(timeIntervalSince1970: (call.getDouble("endsAt") ?? 0) / 1000)
        Task { @MainActor in
            let activities = Activity<RestAttributes>.activities
            let start = Date()
            guard end > start, let title = call.getString("title"),
                  let finished = call.getString("finished"),
                  ActivityAuthorizationInfo().areActivitiesEnabled else {
                for activity in activities {
                    await activity.end(nil, dismissalPolicy: .immediate)
                }
                call.resolve()
                return
            }
            let state = RestAttributes.ContentState(start: start, end: end, title: title, finished: finished)
            let content = ActivityContent(state: state, staleDate: end)
            do {
                if let current = activities.first {
                    await current.update(content)
                    for duplicate in activities.dropFirst() {
                        await duplicate.end(nil, dismissalPolicy: .immediate)
                    }
                } else {
                    _ = try Activity.request(attributes: RestAttributes(), content: content, pushType: nil)
                }
                call.resolve()
            } catch {
                call.reject("Cannot start rest countdown", nil, error)
            }
        }
    }
}
