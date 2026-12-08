# SIP THEORY website (plain HTML, CSS and JavaScript)

No build step and no installs. Open `index.html` in a browser, or host this folder anywhere.

## Files
- `index.html`: the page structure.
- `css/style.css`: all styles (colours, layout, phone and desktop sizes).
- `js/data.js`: the content. Edit flavours, colours, menu items, prices, options and texts here.
- `js/app.js`: everything that moves (flavour changes, drag/swipe, autoplay, scrolling cards, menu, customizer, bag).
- `js/art.js`: the cup and ingredient drawings as SVG.
- `js/vendor/`: the GSAP animation library (GSAP is free to use, see https://gsap.com/licensing).

## Put it on GitHub Pages
1. Create a new repository and upload everything in this folder, keeping `index.html` at the top level.
2. In the repository open **Settings → Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save.
3. After a minute it's live at `https://<your-username>.github.io/<repo-name>/`.

Or with git:
```
git init
git add .
git commit -m "SIP THEORY website"
git branch -M main
git remote add origin https://github.com/<your-username>/<repo-name>.git
git push -u origin main
```

## Notes
- Fonts (Anton, Manrope) load from Google Fonts.
- The bag is remembered in the visitor's browser (localStorage).
- Prices, checkout and the newsletter are demos: no payments, orders or emails are processed. SIP THEORY is a fictional brand.
