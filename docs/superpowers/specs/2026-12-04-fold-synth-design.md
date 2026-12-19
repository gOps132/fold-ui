# Fold Synth — design

## Experience

Replace the public accordion demo with Fold Synth on desktop and mobile. Update the demo navigation and copy, preserve the old section anchor for existing links, and leave unrelated accordion source and registry components alone. The demo follows the page’s surface theme.

Use a fixed six-column by four-row grid of square pads covering C4–B5 chromatically, row-major. The same pad always plays the same pitch at any viewport width. Pads are buttons with note names, visible focus, and keyboard activation. Touch notes respond on contact so multiple fingers can play a chord; keyboard activation and pointer input must not double-trigger. Keep transport and file controls outside the grid.

## Fold motion

A note folds its own tile immediately and sends two progressively softer, silent waves to neighboring tiles by grid distance. The paper surface turns around a crease to reveal its underside, then settles flat. The pad hit area and grid never move. The first checkpoint is the Hinge effect on a narrow phone during both single taps and dense MIDI. Once it reads clearly, add Accordion and Cascade variations using the same trigger and grid. Overlapping waves favor direct hits over neighboring echoes; visual work stays bounded by the number of tiles. Reduced motion replaces rotation with a short highlight.

## Audio and MIDI

Live notes, built-in pieces, and imported files share a polyphonic Web Audio synth. Reuse the existing voice recipes and built-in song data, including built-in accompaniment. Begin audio only after a user gesture. Provide a piece selector, Play/Stop, mute, and progress. Taps remain playable during the track. Stopping or changing songs cancels playback notes and pending playback visuals without disabling live pads. Use a shared playback clock to schedule audio and release visual strikes when notes are due; do not replay a backlog of stale animation after tab suspension. Cap simultaneous audio voices and release resources on unmount.

Accept local `.mid` and `.midi` files through a picker or drop area. Loading selects the file; Play starts it. Nothing is uploaded. Support Standard MIDI formats 0 and 1 with PPQ timing, including tempo changes, note velocities, and overlapping notes; use the synth voice rather than emulating General MIDI programs. Skip the percussion channel. Reject malformed files, unsupported timing/formats, and files larger than 2 MiB with a clear message, leaving the previous selection intact. Report files with no playable notes separately. Preserve imported pitches in audio: pitches outside the grid map to the nearest displayed octave of the same pitch class for visuals only. The existing accordion parser octave-folds audio pitches and uses a single tempo, so the synth cannot use its current output unchanged.

## Verification

Test known MIDI fixtures for multitrack chords, tempo changes, velocity, pitch preservation, and malformed/truncated files. Test tile mapping and ripple bounds at corners and under overlapping triggers. In a browser, check touch chords and keyboard activation, stop/restart and live playing over a track, file selection and error recovery, reduced motion, and dense playback at 320px and desktop widths. Verify that tile hit areas remain stationary and the page doesn’t overflow horizontally.
