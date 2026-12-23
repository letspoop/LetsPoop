<p align="center">
  <img src="logo.png" alt="LetsPoop" width="420">
</p>

<p align="center"><b>Who is pooping now, and where?</b></p>

A lightweight, mobile-first joke site. Press the big button, log your poop, and watch bubbles float up across the map. For poopers only. (Peeing? See our sister site, WePee.)

## 💩 Features

- **One big button.** “I’m pooping now!” finds your ZIP code and posts a Poop Log with a short comment.
- **Live map.** Bubbles such as “Someone pooped in Nokomis, Minneapolis!”
- **Private by default.** Show up as “anonymous Pooper,” or go public with a username.
- **Moderation.** Everything social is reportable, and three reports hide a log.
- **Leave anytime.** Delete single logs or your whole account.

## 🧻 Built with

Plain HTML, CSS and JavaScript on GitHub Pages, [Supabase](https://supabase.com) for accounts and data, and [Leaflet](https://leafletjs.com) for the map.

## 🚽 Setup

1. Create a Supabase project and run `schema.sql` once in the SQL Editor.
2. Turn off **Confirm email** in the Email provider settings.
3. Put your project URL, publishable key and username domain in `config.js`. Never use the secret key.
4. Run `python make_places.py`, then import `places.csv` into the `places` table.
5. Serve locally with VS Code Live Server, or publish with GitHub Pages.

## 📁 Files

| File | Purpose |
|---|---|
| `index.html`, `app.js` | The site |
| `config.js` | Supabase settings |
| `privacy.html` | Terms and privacy |
| `wepee.html` | Under construction, forever |
| `schema.sql` | Database and access rules |
| `delete_account.sql` | Only for databases set up before account deletion was added |
| `make_places.py` | ZIP codes and neighborhood names |

## Roadmap

Version 2: public bathroom pages with descriptions, photos and their own Poop Logs.

## Credits

Maps © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. ZIP data from [GeoNames](https://www.geonames.org) (CC BY 4.0). Logo set in Bagel Fat One.
