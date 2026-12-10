# Yard Bell

**Every Arrival. Every Time.**

Yard check-in + HOT part requests for drivers and employees.

## Who uses it

- **Employees** — request a HOT part (part number, description, job it goes to). Receiver is alerted.
- **Drivers** — check in; can mark HOT and link to an open part request.
- **Receivers** — see the queue and get phone buzzes for HOT arrivals and new requests.

## Always-on phone buzz (receiver)

1. Install free **ntfy** app (iOS / Android).
2. Subscribe to topic: `yardbell-agadocktool`
3. Allow sound + vibration.
4. Optional: open Queue → **Send Test Buzz**.

## HOT part request fields

- Part number (required)
- Description (required)
- Job this goes to (required)
- Employee name (optional)

When the part arrives, driver links the check-in to that request, or marks HOT. Completing the arrival can mark the request filled.

## Open the app

- Single file: download `YardBell.html` and open in Safari/Chrome
- Or host this repo on GitHub Pages
