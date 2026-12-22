# Filterbilderna

Bilderna i `assets/filter/` är 3D-renderade efter måtten i `data/filter.json`. De är inte foton av de filter som säljs. Byt ut dem mot egna foton när du har varuprover.

**Byta till ett foto:** ladda upp två bilder i formatet 5:4 med namnet `<filternyckel>.webp` (1400 px bred) och `<filternyckel>-800.webp` (800 px bred), och ta bort filtrets post i `data/bilder.json` så försvinner måttlinjerna.

**Nytt filter utan bild:** sajten bygger ändå och visar en platshållare.

**Rendera en ny bild** (kräver Python 3.13, `pip install bpy pillow numpy`):

```
python verktyg/rendera.py <filternyckel> 0 1400 32 render
python verktyg/webbbilder.py
```

Lägg till djupet i listan `DJUP` i `rendera.py`. Djupet på filterdukarna (12 mm) är en uppskattning och syns därför inte som mått på sajten.
