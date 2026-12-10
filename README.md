# Yard Bell

**Every Arrival. Every Time.**

Truck-driver check-in for yards. Drivers sign in; receivers get a phone buzz — especially for **HOT** (urgent) items.

## How the always-on buzz works

1. Receiver installs the free **ntfy** app (iOS or Android).
2. In ntfy, subscribe to topic: `yardbell-joemugger87` (or your own topic set in the Dashboard).
3. Driver opens Yard Bell → checks in → checks **HOT item** if urgent.
4. Receiver phone gets a high-priority push and vibrates — even if Yard Bell is closed.

## Live site

After GitHub Pages is on: https://joemugger87.github.io/yard-bell/

## Local use

Open `index.html` or `YardBell.html` in a browser.

## Receiver setup (one time)

1. Install [ntfy](https://ntfy.sh/) (App Store / Play Store).
2. Subscribe to: `yardbell-joemugger87`
3. Allow notifications + sound/vibration for ntfy.
4. Optional: open Yard Bell Dashboard → **Send Test Buzz**.

## Driver use

1. Open Yard Bell Check-In.
2. Name, company, signature.
3. Check **HOT item** if the freight is urgent.
4. Submit — receiver is alerted.

## Status flow

Waiting → Acknowledged → Receiving → Complete
