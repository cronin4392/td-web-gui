# Amcrest PTZ camera

The wireless pan/tilt camera on the rig is an **Amcrest IP2M-841B-V3** at
`192.168.8.202`: 1080p, pan/tilt only, no zoom or focus. Its firmware is
2.800.0000000.14.R, built 2021-05-29. Amcrest firmware is Dahua's, so the
Dahua/Amcrest HTTP API applies.

It is driven from the Input project (`Inputs-32280.toe`) by
`/project1/Webcam/RtspCam_Wireless`, which reads the RTSP stream and moves the
camera.

How much each statement can be trusted:

| Mark | Meaning                                                                   |
| ---- | ------------------------------------------------------------------------- |
| ✅   | Called over CGI against this camera on 2026-11-29, and the result checked |
| 👁    | Seen in the camera's web UI or its own code, but not called over CGI      |
| 📄   | From the published HTTP API spec only                                     |
| ⚠️   | Unclear, or the effect was not observable                                 |

## Talking to the camera

- **Endpoint:** plain HTTP `GET` to `http://192.168.8.202/cgi-bin/<file>.cgi?...`.
  ✅
- **Auth:** HTTP **Digest** with the camera's admin account. ✅ The credentials
  live on the COMP's `Username` / `Password` parameters; don't copy them
  anywhere else.
- **Reads** (`getConfig`, `getStatus`, …) return `key=value` lines, one per
  field, e.g. `table.VideoColor[0][1].Brightness=50`. ✅
- **Snapshot:** `snapshot.cgi?channel=1` returns a JPEG of the current frame.
  It's handy for checking a change without the RTSP stream. ✅

### Success and failure

**`OK` means the camera accepted the request, not that it did anything.** The
camera answers in four ways. ✅

| Reply                          | Meaning                                                                       |
| ------------------------------ | ----------------------------------------------------------------------------- |
| 200, body `OK`                 | Accepted. It may still be ignored: see the "accepted but ignored" cases below |
| 200, body `Error`              | `setConfig` rejected as a whole; nothing in the request was applied           |
| 400, body `Error Bad Request!` | Unsupported code, action or value                                             |
| 200, `key=value` lines         | A read                                                                        |

`webclient_ptz_callbacks` treats anything other than a 200 `OK` as a failure,
which catches the second and third shapes. It can't catch a silent no-op.

## Moving the camera — `ptz.cgi`

### What this camera supports

From `ptz.cgi?action=getCurrentProtocolCaps&channel=0`, then checked by calling
each one: ✅

| Capability                    | Value                                                           |
| ----------------------------- | --------------------------------------------------------------- |
| Pan / tilt                    | Yes                                                             |
| Tilt range                    | −4° to 79°                                                      |
| Speed                         | 1–8                                                             |
| Presets                       | 1–25 (three exist: `Preset1`–`Preset3`)                         |
| Tours                         | 1–8                                                             |
| Absolute / relative moves     | Yes                                                             |
| Privacy mode                  | Yes                                                             |
| Diagonal moves                | **No.** `LeftUp` etc. return `OK` but only pan                  |
| Zoom / focus                  | **No.** `ZoomTele`, `FocusNear` etc. return `OK` and do nothing |
| Iris                          | **No.** `IrisLarge` / `IrisSmall` return 400                    |
| `Continuously` code           | **No.** It returns 400                                          |
| Auto-scan, auto-pan, patterns | No (from caps; not called)                                      |

### Directions and units

- **`Up` raises the tilt angle; `Right` lowers the pan angle.** ✅
- **Reported pan wraps through 0°/360°.** ✅ Driving `Right` from 72°, the
  reading passed 26° and then 296°. ⚠️ It then halted near 280° while the move
  was still running, which looks like the mechanical end stop.
- **Rough speeds:** speed 1 ≈ 25–30°/s, speed 5 ≈ 90°/s, speed 8 ≈ 150°/s. ✅

### Continuous moves: `start` / `stop`

This is what the TD COMP and the web UI's arrows use. `start` begins a move that
**keeps going until a `stop`**, or until it hits the end of its range.

```
/cgi-bin/ptz.cgi?action=start&channel=0&code=<Up|Down|Left|Right>&arg1=0&arg2=<speed>&arg3=0
/cgi-bin/ptz.cgi?action=stop&channel=0&code=<Up|Down|Left|Right>&arg1=0&arg2=<speed>&arg3=0
```

- **`channel=0`.** The spec says PTZ channels start at 1; this camera uses 0. ✅
- **Speed must be in `arg2`.** With `arg1=8, arg2=0` the camera replies `OK` and
  **doesn't move**. ✅ The web UI's JSON-RPC calls put speed in `arg1`; that
  doesn't carry over to the CGI.
- **Change speed with a new `start`.** It changes speed mid-move with no `stop`
  needed. ✅ `parexec_ptz` does this when `Speed` changes.
- **One move at a time.** A second `start` replaces the running one: starting
  `Left` during `Up` turned it into a pan. ✅
- **Any `stop` halts all motion**, whatever `code` it names. ✅
  - **Consequence for `RtspCam_Wireless`:** with two direction toggles on, the
    camera follows only the last one turned on.
  - Turning either toggle off stops the camera, even though the other is still
    on.

### Presets

```
/cgi-bin/ptz.cgi?action=start&channel=0&code=GotoPreset&arg1=0&arg2=<n>&arg3=0
/cgi-bin/ptz.cgi?action=start&channel=0&code=SetPreset&arg1=0&arg2=<n>&arg3=0
/cgi-bin/ptz.cgi?action=start&channel=0&code=ClearPreset&arg1=0&arg2=<n>&arg3=0
/cgi-bin/ptz.cgi?action=setPreset&channel=0&arg1=<n>&arg2=<name>
/cgi-bin/ptz.cgi?action=getPresets&channel=0
```

- **Preset number `<n>` (1–25) goes in `arg2`.** In `arg1` it gets a 400. ✅
- **`SetPreset`** saves the current position. **`GotoPreset`** returns to it
  exactly and needs no `stop`. ✅
- **Renaming** uses the lowercase `setPreset` **action** (not the `SetPreset`
  code), with the number in `arg1` and the name in `arg2`. ✅
- **`getPresets`** returns `Index`, `Name` and `Type` only, with no positions.
  ✅

### Tours

```
/cgi-bin/ptz.cgi?action=start&channel=0&code=StartTour&arg1=<t>&arg2=0&arg3=0
/cgi-bin/ptz.cgi?action=start&channel=0&code=StopTour&arg1=<t>&arg2=0&arg3=0
/cgi-bin/ptz.cgi?action=getTours&channel=0
```

- **Tour number `<t>` (1–8) goes in `arg1`.** In `arg2` alone it gets a 400.
  ✅
- **Tour 1** visits its two stops about 5 s apart. **`StopTour`** halts it where
  it is. ✅
- **To edit tours,** use the codes `AddTour` / `DelTour` (`arg3` = preset) and
  `ClearTour`, or the `PtzTour` config. 📄

### Position: read, absolute, relative

```
/cgi-bin/ptz.cgi?action=getStatus&channel=0
/cgi-bin/ptz.cgi?action=moveAbsolutely&channel=0&arg1=<pan>&arg2=<tilt>&arg3=0
/cgi-bin/ptz.cgi?action=start&channel=0&code=PositionABS&arg1=<pan>&arg2=<tilt°>&arg3=0
/cgi-bin/ptz.cgi?action=moveRelatively&channel=0&arg1=<Δpan>&arg2=<Δtilt>&arg3=0
```

All of these were checked against `getStatus` readings. ✅

- **`getStatus`** returns:
  - `status.MoveStatus`: `Idle` or `Moving`.
  - `status.PresetID`.
  - `status.Postion[0..2]`: **pan° and tilt° in degrees**, plus a zoom that is
    always `1`. The firmware spells it `Postion`.
- **`moveAbsolutely`** takes values normalised to −1..1, and returns 400 for
  degrees.
  - Reported pan = `180 × arg1`, wrapped to 0–360.
  - Reported tilt = `−180 × arg2`.
  - Example: `arg1=0.398889&arg2=-0.088333` lands on exactly 71.8° / 15.9°.
- **`PositionABS`** takes degrees, but pan is in its own frame:
  - Reported pan = `(180 − arg1) mod 360`.
  - Tilt is `arg2` as-is.
  - So to reach a reported pan `P`, send `arg1 = (180 − P) mod 360`.
- **`moveRelatively`** uses two different scales:
  - **Pan:** `arg1 = +0.1` moves the reported pan by −18°, the same direction as
    `Right`.
  - **Tilt:** `arg2 = +0.1` raises it by only **4.6°**. That doesn't match the
    absolute scale; it's what the camera does.

### Privacy mode

```
/cgi-bin/configManager.cgi?action=setConfig&LeLensMask[0].Enable=true
/cgi-bin/configManager.cgi?action=setConfig&LeLensMask[0].Enable=false
```

- **Turning it on** tucks the lens into the body. Tilt reads −6.3°, past the
  normal limit, and the video shows the inside of the housing. ✅
- **While on, moves are ignored:** `Right` returned `OK` and the camera stayed
  still. ✅
- **Turning it off** returns the camera to exactly where it was. ✅
- **The camera manages `LeLensMask[0].LastPosition` itself.** It records the
  position when privacy turns on, and **ignores writes** to it (it still
  replies `OK`). ✅ The web UI's habit of setting it first is unnecessary.

## Camera → Configuration

Everything under Setup → Camera → Configuration is `configManager.cgi`:

```
/cgi-bin/configManager.cgi?action=getConfig&name=VideoColor
/cgi-bin/configManager.cgi?action=setConfig&VideoColor[0][1].Brightness=60&VideoColor[0][1].Contrast=55
```

- **Many fields per request:** one `setConfig` can set many fields. If any part
  is rejected, the whole request is (200 `Error`). ✅
- **Changes apply at once** and read back immediately. ✅ The web UI is
  different: it previews edits as a temporary config and only commits on
  **Save**. 👁
- **Two indexes:** most names take `[channel][profile]`. Channel is always `0`.
  ✅
- **Values outside the UI's list can still be stored.** For example, exposure
  `Mode=5` (iris priority, which this camera doesn't offer) was accepted and
  read back. ✅ Stick to the values in the tables below.

### Profiles

The camera keeps three copies of most image settings and runs one of them:

| Profile index `p` | Name   | UI label |
| ----------------- | ------ | -------- |
| `0`               | Day    | Day      |
| `1`               | Night  | Night    |
| `2`               | Normal | General  |

**Editing an inactive profile changes nothing you can see.** ✅ With Night
running, Brightness 100 on Day left the picture unchanged; the same on Night
brightened it immediately.

Which profile runs is the **Profile Management** tab, `VideoInMode[0]`:

| Profile Management | `Mode` | `Config` | Settable over CGI               |
| ------------------ | ------ | -------- | ------------------------------- |
| General            | `0`    | `[2]`    | ✅ `VideoInMode[0].Config[0]=2` |
| Full Time, Day     | `0`    | `[0]`    | ✅ `VideoInMode[0].Config[0]=0` |
| Full Time, Night   | `0`    | `[1]`    | ✅ `VideoInMode[0].Config[0]=1` |
| Schedule           | `1`    | `[0, 1]` | **No**: use the web UI          |
| Day/Night          | `2`    | `[0, 1]` | **No**: use the web UI          |

- **Current setting:** Full Time, Night.
- **Schedule and Day/Night are web-UI only.** Over CGI, both are rejected:
  - Writing `Config[1]` gets 200 `Error`, so the array can't grow past one entry.
  - `Mode=2` on its own gets 400.
- **What the web UI writes** (👁):
  - **Schedule:** sets the Day window in `TimeSection[0][0]` as
    `"1 HH:MM:SS-HH:MM:SS"`.
  - **Day/Night:** follows the light sensor and greys out the Day & Night tab.

### Picture

Every key below was written, read back and restored. ✅

| UI field   | Key                                       | Values           |
| ---------- | ----------------------------------------- | ---------------- |
| Brightness | `VideoColor[0][p].Brightness`             | 0–100            |
| Contrast   | `VideoColor[0][p].Contrast`               | 0–100            |
| Saturation | `VideoColor[0][p].Saturation`             | 0–100            |
| Sharpness  | `VideoInSharpness[0][p].Sharpness`        | 0–100            |
| Gamma      | `VideoColor[0][p].Gamma`                  | 0–100            |
| Mirror     | `VideoImageControl[0].Mirror`             | `true` / `false` |
| Flip       | `VideoImageControl[0].Flip` + `.Rotate90` | see below        |

**`VideoImageControl` has no profile index**: mirror and flip apply to every
profile.

| UI Flip | `Flip`  | `Rotate90` |
| ------- | ------- | ---------- |
| 0°      | `false` | `0`        |
| 90°     | `false` | `1`        |
| 180°    | `true`  | `0`        |
| 270°    | `false` | `2`        |

**Rotating 90°/270° turns the stream portrait (1072×1920) and drops RTSP
readers.** `Rotate90=1` is clockwise. ✅ TD's `/project1/Webcam/videostreamin1`
warned "Failed to open file" until the rotation was undone, then recovered on
its own.

Some keys are stored but have no UI on this model; all are writable, but their
effect is unchecked ⚠️:

- `VideoColor.Hue` and `.ChromaSuppress`.
- `VideoColor.Style` (`Standard` / `Gentle` / `Flamboyant`).
- `VideoInSharpness.Level`.
- `VideoImageControl.Stable` and `.Freeze`.

### Exposure

Every key below was written, read back and restored. ✅

| UI field     | Key                                         | Values                                                        |
| ------------ | ------------------------------------------- | ------------------------------------------------------------- |
| Anti-flicker | `VideoInExposure[0][p].AntiFlicker`         | `0` Outdoor, `1` 50 Hz, `2` 60 Hz                             |
| Mode         | `VideoInExposure[0][p].Mode`                | `0` Auto, `7` Gain priority, `8` Shutter priority, `4` Manual |
| Gain range   | `VideoInExposure[0][p].GainMin` / `GainMax` | 0–100; used by Gain priority and Manual                       |
| Shutter      | `VideoInExposure[0][p].Value1` / `Value2`   | min / max in ms; used by Shutter priority and Manual          |
| 3D NR        | `VideoInDenoise[0][p].3DType`               | `Auto` (ON), `Off`                                            |
| 3D NR Level  | `VideoInDenoise[0][p].3DAutoType.AutoLevel` | 0–100                                                         |

👁 The web UI shows the gain and shutter fields only in the modes that use them,
and Anti-flicker "Outdoor" narrows the modes and shutter speeds it offers.

### BLC Mode

Every key below was written, read back and restored. ✅

| UI  | `VideoInBacklight[0][p].Mode` | Extra fields                                                         |
| --- | ----------------------------- | -------------------------------------------------------------------- |
| OFF | `Off`                         | —                                                                    |
| BLC | `Backlight`                   | `BacklightMode`: `Default` or `Region`, plus `BacklightRegion[0..3]` |
| HLC | `GlareInhibition`             | `GlareInhibition` 1–100                                              |
| WDR | `WideDynamic`                 | `WideDynamicRange` 1–100                                             |

`BacklightRegion` is `[x1, y1, x2, y2]` on a 0–8191 grid. 👁

### WB (white balance)

Every key below was written, read back and restored. ✅

| UI              | `VideoInWhiteBalance[0][p].Mode` | Extra fields                                                  |
| --------------- | -------------------------------- | ------------------------------------------------------------- |
| Auto            | `Auto`                           | —                                                             |
| Sunny           | `Natural`                        | —                                                             |
| Night           | `StreetLamp`                     | —                                                             |
| Outdoor         | `Outdoor`                        | —                                                             |
| Customized      | `Manual`                         | `GainRed`, `GainBlue`: 0–100                                  |
| Regional Custom | `ManualDatum`                    | `ManualDatumRect[0..3]` ⚠️ scale unconfirmed (default 0–1000) |

⚠️ No visual check was possible here: the live Night profile is black-and-white.

### Day & Night

| UI          | Key                                 | Values                                           |
| ----------- | ----------------------------------- | ------------------------------------------------ |
| Mode        | `VideoInDayNight[0][p].Mode`        | `Color`, `BlackWhite` (B/W), `Brightness` (Auto) |
| Sensitivity | `VideoInDayNight[0][p].Sensitivity` | `1` high, `2` medium, `3` low; used by Auto      |
| Delay       | `VideoInDayNight[0][p].Delay`       | 2–10 s; used by Auto                             |

- **Range is enforced.** All of these wrote and read back, and `Delay=11` is
  rejected with 400. ✅
- ⚠️ **No visible effect yet.** Switching the live Night profile to `Color` didn't
  turn the snapshot colour within a second or two. The Night profile's manual IR
  light may keep it mono.

### IR Light

The IR settings live in **`Lighting_V2`**, which has a third index for the light
type: `[0][p][0]` is the IR LEDs, and `[0][p][1]` is an `AIMixLight` entry with
no usable UI.

| UI field  | Key                                         | Values                             |
| --------- | ------------------------------------------- | ---------------------------------- |
| Mode      | `Lighting_V2[0][p][0].Mode`                 | `Manual`, `Auto` (smart IR), `Off` |
| Intensity | `Lighting_V2[0][p][0].MiddleLight[0].Light` | 0–100, used by Manual              |

- **Checked:** these were written, read back and restored. ✅
- ⚠️ **Effect on the image not checked.**
- 👁 **Don't use the older `Lighting` config.** It also exists, but the web UI
  ignores it.

### Indicator Light

`LightGlobal[0].Enable`: `true` is ON, `false` is OFF. ✅ It controls the status
LED on the camera body and is not per profile.

### Legacy `VideoInOptions`

The camera still answers `getConfig&name=VideoInOptions`. ✅

- **Layout:** Day settings sit at the top level, with `NightOptions.*` /
  `NormalOptions.*` copies beneath. `python-amcrest` writes this form.
- **Write the split configs above instead.** They're what the web UI reads, and
  the spec marks `VideoInOptions` as superseded. 📄 Writing it wasn't tested.

## Sources

- **The camera itself, 2026-11-29:**
  - Every call above, made over CGI from TouchDesigner with the COMP's
    credentials, each checked by reading it back or with `getStatus`.
  - The web UI's scripts: `/jsCore/modules/ptzControl.js`,
    `/jsCore/modules/ptzSetting.js` and `/js/cameraNewConfig.js`.
- **The TD COMP:** `/project1/Webcam/RtspCam_Wireless` in `Inputs-32280.toe`,
  i.e. `parexec_ptz` and `webclient_ptz_callbacks`.
- **[API of HTTP Protocol Specification V3.26](https://cdn.shopify.com/s/files/1/0747/5383/5293/files/HTTP_API_3.26.pdf)**
  (Dahua family, 2023): §8.1 PTZ, §5.1–5.8 camera settings.
- **[Amcrest HTTP Protocol API Specifications Rev 2.12](https://support.amcrest.com/hc/en-us/article_attachments/360012029291)**
  (2017).
- **[python-amcrest](https://github.com/tchellomello/python-amcrest)**
  (`ptz.py`, `video.py`).
