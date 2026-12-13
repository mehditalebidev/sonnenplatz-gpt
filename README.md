# Sonnenplatz (GPT version) — Munich in the sun

Find the sunniest beer gardens in Munich. The app draws an isometric city from OpenStreetMap data and moves the building shadows with the sun. Pick a garden and a time, and see whether the garden is in the sun. This is a second version of the same idea as [sonnenplatz-claude](https://github.com/mehditalebidev/sonnenplatz-claude), made with another AI coding model.

## Features

- Isometric 3D buildings from OpenStreetMap (`public/munich.json`).
- Sun position and shadows for any date and time.
- `scripts/fetch-osm.py` downloads fresh OSM extracts around the featured gardens.
- `scripts/check.cjs` is a browser check with Playwright: `node scripts/check.cjs http://localhost:8000`.

Map data © OpenStreetMap contributors, available under the [ODbL](https://www.openstreetmap.org/copyright).

## Run it locally

The app is plain HTML, CSS and JavaScript. It has no build step.

1. Clone the repository.
2. Start a static file server:

   ```bash
   python3 -m http.server 8000 --directory public
   ```

3. Open <http://localhost:8000>.

## Deploy

The repository has a `wrangler.jsonc` for [Cloudflare Workers static assets](https://developers.cloudflare.com/workers/static-assets/).

```bash
npx wrangler deploy
```

Any other static host (GitHub Pages, Netlify) also works. Upload the `public` folder.

## Contributing

Contributions are welcome.

1. Fork the repository and make a branch for your change.
2. Make your change. Run `node scripts/check.cjs http://localhost:8000` and make sure that it passes.
3. Do not commit secrets, `.env` files or personal data.
4. Open a pull request. Describe what you changed and why.

For a large change, open an issue first so that we can discuss it.

## License

MIT. See [LICENSE](LICENSE).
