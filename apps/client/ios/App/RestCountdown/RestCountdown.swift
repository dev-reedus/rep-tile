import ActivityKit
import SwiftUI
import WidgetKit

private let accent = Color(red: 0.43, green: 0.91, blue: 0.55)

private struct Remaining: View {
    let context: ActivityViewContext<RestAttributes>

    var body: some View {
        if context.isStale {
            Image(systemName: "checkmark.circle.fill").foregroundStyle(accent)
        } else {
            Text(timerInterval: context.state.start...context.state.end, countsDown: true)
                .monospacedDigit()
                .multilineTextAlignment(.trailing)
                .lineLimit(1)
                .minimumScaleFactor(0.65)
        }
    }
}

@main
struct RestCountdown: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: RestAttributes.self) { context in
            HStack(spacing: 12) {
                Image(systemName: "timer")
                    .font(.title)
                    .foregroundStyle(accent)
                VStack(alignment: .leading, spacing: 2) {
                    Text("RepTile").font(.caption.bold()).foregroundStyle(accent)
                    Text(context.isStale ? context.state.finished : context.state.title)
                        .font(.headline)
                }
                Spacer(minLength: 0)
                Remaining(context: context).font(.title.bold()).frame(maxWidth: 124)
            }
            .padding()
            .foregroundStyle(.white)
            .activityBackgroundTint(Color(red: 0.06, green: 0.13, blue: 0.10))
            .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label("RepTile", systemImage: "timer").foregroundStyle(accent)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Remaining(context: context).font(.title2.bold()).frame(width: 104)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text(context.isStale ? context.state.finished : context.state.title)
                }
            } compactLeading: {
                Image(systemName: "timer").foregroundStyle(accent)
            } compactTrailing: {
                Remaining(context: context).font(.caption.bold()).frame(width: 54)
            } minimal: {
                Image(systemName: context.isStale ? "checkmark" : "timer").foregroundStyle(accent)
            }
            .keylineTint(accent)
        }
    }
}
