# "One shared model of the world" page

- `index.html` is served at https://openbep.com/one-model/. It describes OpenBEP's long-term goal: publicly funded buildings hand over their original model, a non-sensitive public layer joins one city model, the duty to keep it current passes to each new owner or renovation, and the data converges on one shared parameter set.
- French copies (`fr/index.html`, and `local/fr/index.html` for the local AI page) are written by `python3 translations/build_pages.py` from the English master and the `fr` column of `translations/canbim_strings.csv`; never edit them by hand. Japanese is not done yet: fill the `ja` cells, run the same build, and add `ja` to the page in `assets/langlinks.js` and to the header language list.
- Every source is a public page that was opened before it was cited. Quotes are word for word. Never copy research notes or licensed standards into the repository.
