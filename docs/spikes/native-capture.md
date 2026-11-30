# Native capture: the app or the device

Decision: the app takes the picture (`snapshot`), and `--capture device` asks for the device's screen (`simctl`, `adb`). An app that has no `snapshot` (React Native, Android before 10) is shot from the device. Any other failure of `snapshot` is an error, never a silent device shot.

## Numbers

`PillButton` in `examples/swiftui` (iPhone 17, iOS 27.2 simulator) and `examples/compose` (API 35 emulator). 20 rounds, new props each round, both ways each round, in alternating order. Server time of the shot in ms, without the CLI's start.

|                | shot p50 | p90  | max   | of which capture p50 | p90  | max   |
| -------------- | -------- | ---- | ----- | -------------------- | ---- | ----- |
| iOS, app       | 67       | 109  | 125   | 22                   | 45   | 58    |
| iOS, `simctl`  | 596      | 3957 | 10767 | 552                  | 3912 | 10705 |
| Android, app   | 72       | 80   | 85    | 25                   | 27   | 28    |
| Android, `adb` | 565      | 750  | 862   | 522                  | 608  | 650   |

Budgets: app under 100 ms, met at p50 (iOS p90 is 109). Device under 450 ms, not met. The machine was at load 275-450, so the device numbers are pessimistic; the app's barely notice.

## Same pixels

The two pictures were equal in all 40 rounds, pixel for pixel. So neither was a frame behind.

## Overlays

|                            | app                                       | device               |
| -------------------------- | ----------------------------------------- | -------------------- |
| iOS keyboard               | not in the picture, whole component shows | covers the component |
| iOS status bar             | not in the picture                        | in the picture       |
| SwiftUI `.alert`           | in the picture                            | in the picture       |
| Compose `Dialog`           | **not in the picture**, and no scrim      | in the picture       |
| Android notification shade | not in the picture                        | covers the component |

Not tried: dev menu (React Native only, which has no `snapshot`), iOS banners, video, Metal, `SurfaceView`, a physical device. A Compose `Popup` is its own window like `Dialog`, so expect the same.

A Compose doc that shows a dialog needs `--capture device`.
