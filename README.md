# Spotter

Dnevnik treninga u teretani za dvoje. Web aplikacija (PWA) na https://spotter-gym.github.io

- `index.html`, `app.js`, `data.js` – aplikacija (vježbe i početni plan od 3 dana)
- `plans.js` – početni planovi za 2, 4 i 5 dana + prilagodba iskustvu i cilju
- `cloud.js` – Supabase prijava, spremanje, povezivanje partnera, PWA
- `sw.js`, `manifest.json`, `icons/` – instalacija na mobitel i rad sa slabim signalom
- `vendor/supabase.js` – Supabase JS klijent

Podaci su u Supabaseu (projekt `spotter`, Frankfurt), zaštićeni pravilima pristupa (RLS).

## Slike vježbi
Dio slika vježbi preuzet je iz [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (javna domena, Unlicense).
