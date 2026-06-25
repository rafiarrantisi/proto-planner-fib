# Cost-Aware Desk Survey Engine (Prototype)

Prototype yang membuktikan secara metodologis lima perbaikan terhadap sistem desk
survey internal operator fiber, di atas graph jalan nyata dari OpenStreetMap
dengan data jaringan yang sepenuhnya sintetis. Tidak menggunakan, meminta, atau
mengasumsikan akses ke data internal operator mana pun.

Bahasa pada antarmuka dan dokumen: Indonesia formal dengan istilah teknis Inggris
yang lazim. Tidak ada tanda hubung panjang (em dash) pada teks yang ditampilkan.

## Yang dibuktikan

Lima metodologi, masing-masing menutup satu titik logika lemah pada desk survey:

1. **Cost model sadar metode.** Biaya per segmen dihitung dari metode konstruksi
   (aerial, underground, boring), bukan satu tarif flat per km.
2. **Constraint layer.** Estimasi sadar terhadap kendala fisik dan perizinan
   (sungai, rel, tol, zona terbatas). Hard memutar, soft menaikkan biaya.
3. **Pemilihan node berbasis biaya end to end.** Node dipilih berdasarkan total
   biaya A ke A', bukan jarak terdekat. Kandidat termurah sering bukan terdekat.
4. **Pathfinding biaya-minimum yang transparan.** A\* dengan heuristic admissible
   menjamin jalur biaya-minimum, plus detour ratio dan flag feasibility eksplisit.
5. **Optimasi cluster.** Beberapa permintaan berdekatan digabung menjadi satu
   titik distribusi bersama; biaya gabungan dibandingkan dengan akses independen.

## Arsitektur

Engine analisis ditulis sebagai modul TypeScript murni tanpa dependensi React,
sehingga testable dan portable (mis. ke backend) tanpa perubahan.

```
src/
  analysis/        engine murni (testable, tanpa React)
    geo.ts             helper geospasial
    road-graph.ts      build ngraph + snap Flatbush + routing dasar
    constraints.ts     M2 constraint layer (Flatbush + Turf)
    cost-model.ts      M1 cost model sadar metode
    routing.ts         M3 cost-weighted A* (RoadRouter)
    node-selection.ts  M4 pemilihan node E2E + BackboneRouter
    clustering.ts      M5 recursive capacity-aware k-means
    pipeline.ts        orkestrasi per-order dan batch
  workers/           Web Worker (Comlink) pembungkus engine
  store/             state Zustand
  components/        UI desk survey (panel, tabel, peta, estimasi)
  config/            area studi, tarif, parameter engine
  types/             tipe domain bersama
scripts/           generator data (Overpass OSM + sintetis seeded)
public/data/       data statis ter-generate (di-commit)
```

Seluruh komputasi berat berjalan di Web Worker agar UI tidak membeku.

## Strategi data dan kejujuran

Seluruh data berjalan dari file statis di `public/data/`, di-generate sekali dan
di-commit. Tidak ada fetch API eksternal saat runtime kecuali geocoding opsional
yang punya fallback.

| Layer | Status | Sumber |
|---|---|---|
| Road graph dan jalan | Nyata (derived) | OpenStreetMap via Overpass |
| Constraint (sungai, rel, tol) | Nyata (derived) | OSM tags dan buffer |
| Constraint (zona terbatas) | Aproksimasi | Indikatif |
| Backbone network dan node | Sintetis | Seeded RNG (deterministik) |
| Kapasitas (spare strand, spare port) | Sintetis | Seeded RNG |
| Tarif biaya | Ilustratif | Rasio FBA/Cartesian 2025 |

Posisi jujur: pipeline menerima sumber data apa pun. Begitu data jaringan dan
kapasitas nyata operator dimasukkan, engine yang sama langsung memberi hasil
nyata. Yang dibuktikan prototype ini adalah metodologi dan kebenaran algoritmik,
bukan angka final. Rasio tarif transferable; absolut rupiah perlu kalibrasi.

## Cara menjalankan

Prasyarat: Node 20 atau lebih baru.

```bash
npm install        # pasang dependency
npm run dev        # jalankan dev server (Vite)
npm test           # unit test engine (Node test runner via tsx)
npm run build      # build produksi
```

Data sudah ter-generate dan ter-commit di `public/data/`. Untuk membangun ulang
dari OpenStreetMap (butuh koneksi internet ke Overpass):

```bash
npm run gen:all        # road graph + constraints + backbone
# atau terpisah:
npm run gen:roadgraph
npm run gen:constraints
npm run gen:backbone
```

Generator bersifat deterministik: road graph dan constraint memakai cache Overpass
on-disk, backbone memakai seeded RNG, sehingga regenerasi menghasilkan output
identik. Validasi engine pada data nyata:

```bash
npm run validate       # build engine + uji rute + satu order penuh
```

## Skrip demo

Alur tunggal yang menunjukkan kelima metodologi secara berurutan:

1. Buka tab **Per order**, klik **Contoh** untuk memuat titik A (Pondok Pinang)
   dan A' (Bintaro), filter Site Type kosong (semua). Klik **Jalankan analisis**.
   Dua tabel kandidat muncul, menyerupai desk survey.
2. Perhatikan kolom **Biaya E2E** dan urutannya. Tabel Source menampilkan badge
   "Termurah bukan terdekat": node terdekat jauh lebih mahal end to end daripada
   node sedikit lebih jauh (metodologi 3).
3. Buka panel **Perbandingan estimasi**: Estimasi Naive (A ke A' langsung, tarif
   flat) versus Tersegmentasi (akses baru plus backbone reuse). Lihat rincian
   metode pada kartu tersegmentasi (metodologi 1) dan penghematannya.
4. Pada peta, layer constraint aktif. Klik baris kandidat untuk menyorot jalur
   pemenang. Rute akses memutar menghindari zona terbatas hard, dengan flag
   "Memutar hindari hard-block" (metodologi 2 dan 4). Pada contoh ini sebagian
   kandidat ditandai "Tak terjangkau": node tersebut tidak dapat dicapai tanpa
   menembus hard-block, sehingga engine memberi sinyal feasibility eksplisit
   alih-alih diam-diam mengembalikan angka. Taruh A' di dalam zona hard untuk
   memunculkan kasus noValidPath pada estimasi.
5. Cari kandidat dengan **Status Kapasitas** Menipis atau Habis untuk validasi
   kapasitas (menjawab gap kapasitas yang memang butuh data nyata).
6. Pindah ke tab **Batch cluster**, klik **Contoh**, lalu **Jalankan clustering**.
   Beberapa permintaan berdekatan menjadi titik distribusi bersama; lihat selisih
   biaya cluster bersama versus akses independen (metodologi 5).

Penutup: ini bukti metodologi di atas data sintetis dan graph nyata OSM, siap
dikalibrasi ke data internal bila disetujui.

## Catatan teknis

- **Admissibility heuristic A\*.** Karena bobot edge adalah biaya bukan jarak,
  heuristic memakai jarak garis lurus dikali rate termurah (batas bawah biaya
  tersisa), sehingga A\* menjamin jalur biaya-minimum.
- **Validasi kapasitas.** Spare strand dan spare port membedakan "jalur ada
  secara fisik" dari "jalur dapat dipakai". Pada produksi, field ini diisi dari
  asset database nyata.
- **Constrained k-means sebagai upgrade.** Recursive split cukup untuk prototype.
  Metode rigor adalah constrained k-means via min-cost-flow (capacitated facility
  location, NP-hard).
- **Jalur produksi routing.** Untuk produksi, constraint sebagai hard-block paling
  tepat diimplementasikan dengan routing engine yang mendukung exclude_polygons
  natif dan costing per-request (Valhalla), atau pgRouting/PostGIS, menggantikan
  ngraph client-side.

## Tech stack

Vite, React 19, TypeScript strict, react-leaflet + Leaflet (basemap CartoDB
Positron), Turf.js, Flatbush, ngraph.graph + ngraph.path, ml-kmeans, Comlink,
Zustand, Recharts, Tailwind CSS. Generator data memakai Overpass API.
