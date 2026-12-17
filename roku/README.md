# Morning Board for Roku

A native SceneGraph channel for the bedroom TV. It loads the same board as the web app from `GET https://morning-board.apps.grok.bot/api/board` and draws it in a 1920×1080 layout over `tvos-backdrop.jpg`.

The view token is typed once on the Roku and stored in the device registry (`MorningBoard`). It is sent as `X-View-Token`. Nothing in this package is a secret. A `401` clears the saved token and returns to the lock screen. Celsius is the default; a `°F` choice on the Roku is remembered on the device and overrides the board setting.

## Sideload

1. On the Roku remote, press **Home** three times, **Up** twice, then **Right, Left, Right, Left, Right**. Enable developer mode, set a password, and note the IP address. Reboot if it asks.
2. From this directory, run `./build.sh`. It writes `morning-board-roku.zip` with `manifest` at the **root** of the archive (not inside a folder).
3. On a computer on the same network, open `http://<roku-ip>`, sign in with the developer password, and upload the zip in the Development Application Installer.
4. Launch **Morning Board**. Press **OK**, then enter the view token with the on-screen keyboard or the Roku mobile app keyboard.
5. **OK** or **Replay** refreshes. The **\*** key opens Refresh now, Switch °C / °F, Change view token, Clear saved token, and Cancel.

The board refreshes on its own at `settings.refreshSeconds` (five minutes unless the board says 60 or 900).

If the installer rejects the zip, run `unzip -l morning-board-roku.zip` and confirm the first paths are `manifest`, `source/`, `components/`, and `images/` — not `roku/manifest`.

## On screen

The header shows the device-local clock, the date, the day type (`name · mode`), Tampa weather (or whatever `weather.location` is), high and low, and `Updated 7:45 AM` or `Refreshing...`.

Three glass panels follow Adam's order: **TODAY**, **GROK BOTS**, **EMAILS**. A hard block (`hard-block` or `hard_block`) gets an amber dot. Optional events get a quiet Optional tag. Emails show five rows and `+N more`. An empty mailbox says All clear.

Custom widgets that are not hidden sit in a bar along the bottom. Left and Right move between them when there is more than one, and collapse or expand the bar when there is one. The bar stays off when the list is empty.

## Rebuild the art

`python3 generate_assets.py` rewrites the icons, splashes, scrim, and the 1080p backdrop from `public/tvos-backdrop.jpg`. `./build.sh` checks those sizes, parses every XML file, and scans the BrightScript before it zips.
