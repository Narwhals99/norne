# Equipment picture

The Inventory screen's Equipment panel shows each character's full body with lines from the gear boxes to the hands,
feet, head and so on. The picture comes from the [character maker](../../maker/README.md): pressing Save there also
renders the character from the front and saves it with the look.

```sh
python3 tools/figshot/build_app.py .          # patch maker/index.html (re-runnable)
python3 tools/figshot/build_app.py . --check  # is the checked-in page up to date?
```

Run it last, after the maker generator and the Bugfolk, portrait and Kenku steps: the generator's look_save.py rewrites
`lookSave()`.

The picture is a JPEG for the colours plus a PNG mask for the see-through edge (iPhones can't save WebP from a canvas),
cropped to the body and at most 640 px tall, about 40 to 60 KB together, with the spots the lines attach to measured
from the skeleton after the height pass. `js/sync.js` puts it on the card as `figShot`; `js/views.js` `invDoll` draws it.
A character saved before this has no picture until its player opens the maker and presses Save once.
