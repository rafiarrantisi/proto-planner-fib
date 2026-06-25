# Implementation Plan: Prototype "Cost-Aware Desk Survey Engine"

Dokumen ini adalah brief teknis untuk Claude Code. Tujuannya membangun sebuah prototype yang membuktikan secara metodologis lima usulan perbaikan terhadap sistem desk survey internal sebuah operator fiber, tanpa menggunakan data internal operator tersebut sama sekali. Bahasa di dalam prototype dan dokumen: Indonesia formal dengan istilah teknis Inggris yang lazim. Tidak menggunakan tanda hubung panjang (em dash) di mana pun pada teks yang ditampilkan ke pengguna.

---

## 0. Tujuan dan batasan

**Yang dibuktikan.** Lima metodologi, masing-masing menutup satu titik logika yang lemah pada sistem desk survey yang ada:

1. Cost model yang membedakan metode konstruksi per segmen (bukan tarif flat per km).
2. Constraint layer yang membuat estimasi sadar terhadap kendala fisik dan perizinan.
3. Pemilihan node berdasarkan total biaya ujung ke ujung (bukan jarak terdekat).
4. Pathfinding biaya-minimum yang transparan (bukan jalur pertama yang ditemukan).
5. Optimasi gabungan beberapa permintaan berdekatan menjadi satu titik distribusi bersama.

**Untuk siapa.** Demo akan dipresentasikan ke seorang VP infrastruktur fiber yang sudah paham penuh sistem desk survey internalnya. Prototype harus secara visual berparalel dengan sistem itu (input alamat/koordinat, pencarian node terdekat, dua tabel kandidat, dua estimasi biaya, peta dengan layer Site Type) agar VP langsung mengenali konteksnya, lalu menonjolkan kelima perbedaan secara jelas.

**Batasan keras.**
- Tidak boleh memakai, meminta, atau mengasumsikan akses ke data internal operator. Seluruh data jaringan pada prototype bersifat sintetis namun terstruktur agar menyerupai bentuk data nyata.
- Prototype, bukan sistem produksi. Utamakan kejelasan demonstrasi dan kebenaran metodologi, bukan kelengkapan fitur produksi.
- Seluruh angka biaya bersifat ilustratif dan dapat dikonfigurasi. Sumber rasio default disebutkan, namun absolut perlu kalibrasi.

---

## 1. Keputusan arsitektur

**Bangun repo baru yang fokus, lalu port modul engine yang sudah terbukti dari proyek terdahulu.**

Asumsi: pembuat memiliki repo proyek terdahulu bernama "Perencana Fiber Bandung Raya" (React 19 + TypeScript + Vite, dengan modul constraint, cost-aware routing A\*, recursive capacity-aware k-means, dan orkestrasi Web Worker via Comlink). Apabila repo itu tersedia sebagai referensi pada filesystem, port dan adaptasi modul engine-nya. Apabila tidak tersedia, bangun modul-modul tersebut dari spesifikasi pada Bagian 5 dokumen ini, karena spesifikasinya sudah cukup lengkap untuk diimplementasikan dari awal.

**Yang di-port (engine, bagian sulit yang sudah teruji):**
- Klasifikasi constraint berbasis spatial index (Flatbush) dengan severity hard dan soft.
- Cost-weighted A\* di atas road graph (ngraph), dengan edge hard-block di-skip.
- Recursive capacity-aware k-means dengan snap-to-road centroid.
- Orkestrasi komputasi berat di Web Worker.

**Yang dibangun baru (cangkang per-order desk survey):**
- Workflow per-order: input titik A dan A', pencarian kandidat node, pemilihan, estimasi.
- Modul pemilihan node berbasis biaya E2E (ini bagian algoritmik baru utama, lihat M4).
- Panel perbandingan dua estimasi (naive vs tersegmentasi) yang berparalel dengan sistem desk survey.
- UI yang sengaja dibuat menyerupai tata letak desk survey.

**Yang dibuang (jangan dibawa dari repo lama, di luar ruang lingkup):** demand grid H3, whitespace/overbuild, capex/ROI/NPV, slider budget, fasing, MST feeder network-wide. Semua itu milik konteks planner, bukan desk survey.

---

## 2. Ruang lingkup

**In-scope:** kelima metodologi pada Bagian 0, dirangkai dalam workflow per-order desk survey, plus satu mode batch untuk metodologi ke-5, di atas data sintetis terstruktur dengan road graph dan constraint nyata dari OpenStreetMap.

**Out-of-scope secara eksplisit (jangan dibangun):**
- Integrasi ke database atau API internal apa pun.
- Autentikasi, manajemen pengguna, multi-tenant.
- Persistensi server-side. Prototype berjalan penuh di browser dengan data statis pre-generated.
- Demand analysis, whitespace, capex phasing, MST feeder network-wide (milik planner, bukan desk survey).
- Penyempurnaan UI yang tidak menambah kejelasan demonstrasi metodologi.

---

## 3. Tech stack

Pertahankan stack proyek terdahulu agar port modul mulus.

| Layer | Pilihan |
|---|---|
| Build dan UI | Vite + React 19 + TypeScript (strict) |
| Peta | react-leaflet + Leaflet (rendering canvas), basemap CartoDB Positron |
| Geospasial | Turf.js, Flatbush (spatial index R-tree) |
| Routing | ngraph.graph + ngraph.path (A\* cost-weighted) |
| Klasterisasi | ml-kmeans + recursive wrapper buatan |
| Paralelisme | Comlink (Web Worker) |
| State | Zustand |
| Charts | Recharts (hanya untuk bar perbandingan biaya, secukupnya) |
| Styling | Tailwind CSS |
| Pre-generate data (build-time) | Overpass API (OSM jalan dan constraint), opsional Nominatim (geocoding) |

Tidak menambah dependency di luar daftar ini kecuali ada justifikasi kuat.

---

## 4. Strategi data

Seluruh data berjalan dari file statis di `public/data/`, di-generate sekali saat build dan di-commit. Tidak ada fetch API eksternal saat runtime, kecuali geocoding opsional yang punya fallback.

### 4.1 Area studi

Pilih bounding box di Jakarta Selatan agar VP langsung mengenali geografinya (area pada sistem desk survey yang dia kenal): meliputi Cilandak, Kebayoran Lama, Pondok Indah, Pasar Minggu, hingga Bintaro. Tetapkan bbox sebagai konstanta konfigurasi sehingga area dapat diganti dengan satu parameter. Contoh bbox indikatif (sesuaikan saat implementasi): lng 106.76 hingga 106.83, lat -6.31 hingga -6.23.

### 4.2 Road graph (nyata, dari OSM)

Generator mengambil jalan dari Overpass untuk bbox di atas, membangun graph routable, dan menyimpannya statis. Terapkan kompresi node degree-2 untuk menyusutkan ukuran graph sambil mempertahankan konektivitas penuh. Ekstrak hanya largest connected component agar tidak ada node yang unreachable. Tiap edge menyimpan tipe jalan (highway tag) sebagai dasar penentuan metode konstruksi default.

### 4.3 Synthetic backbone network (sintetis, terstruktur menyerupai data nyata)

Ini inti yang memungkinkan demonstrasi pemilihan node dan validasi kapasitas. Generator membuat jaringan backbone sintetis dengan seeded RNG (deterministik) di atas area studi, dengan skema berikut.

```ts
type SiteType = 'P0_HUB' | 'DWDM' | 'METRO_E' | 'FO_HUB';

interface BackboneNode {
  id: string;            // format menyerupai data nyata, mis. "12JKS0331"
  name: string;          // mis. "CILANDAKKKO1_CM"
  siteType: SiteType;
  lat: number;
  lng: number;
  portCapacityTotal: number;   // jumlah port/kapasitas terminasi
  portCapacityUsed: number;    // spare = total - used
}

interface BackboneSegment {     // edge pada graph backbone existing
  id: string;
  fromNodeId: string;
  toNodeId: string;
  geometry: GeoJSON.LineString; // di-route mengikuti jalan, bukan garis lurus
  lengthM: number;
  strandsTotal: number;         // total core/strand pada kabel
  strandsUsed: number;          // spare = total - used (ini kapasitas riil)
  installMethod: 'aerial' | 'underground' | 'boring';
}
```

Distribusi Site Type harus realistis secara hierarki: sedikit P0 Hub (1 sampai 2), beberapa DWDM (2 sampai 4), beberapa Metro-E (5 sampai 10), banyak FO Hub (puluhan, paling dekat ke akses). Node ditempatkan di dekat jalan utama. Segment menghubungkan node mengikuti road graph (gunakan A\* untuk men-generate geometri segment yang realistis). Sebagian segment sengaja diberi `strandsUsed` mendekati `strandsTotal` (kapasitas menipis) agar demonstrasi validasi kapasitas terlihat.

Penting: kapasitas (spare strands, spare ports) ini sintetis. Pada produksi, field ini diisi dari asset database operator. Slot datanya sudah disediakan agar metodologi capacity-aware dapat ditunjukkan sekarang.

### 4.4 Constraint polygons (nyata derived plus aproksimasi)

Generator membuat FeatureCollection poligon kendala untuk area studi, sebagian derived dari OSM (sungai dan sempadan, rel kereta dan right-of-way, jalan tol dan motorway buffer) dan sebagian aproksimasi (zona terbatas indikatif). Skema:

```ts
interface ConstraintPolygon {
  id: string;
  category: 'river' | 'rail_row' | 'toll_row' | 'restricted' | string;
  severity: 'hard' | 'soft';
  methodForce: 'underground' | 'boring' | null;  // metode yang dipaksakan bila soft
  costMultiplier: number;                          // pengali biaya bila soft
  provenance: 'real_osm' | 'approximated';
  geometry: GeoJSON.Polygon;
}
```

### 4.5 Geocoding

Untuk menghindari dependency runtime, input lokasi A dan A' mendukung tiga cara: input lat/long langsung, klik pada peta, dan opsional input alamat yang di-forward-geocode via Nominatim. Bila Nominatim gagal atau rate-limited, fallback ke input koordinat. Jangan menjadikan geocoding sebagai jalur kritis.

### 4.6 Determinisme dan provenance

Seluruh bagian sintetis memakai seed RNG tetap sehingga regenerasi menghasilkan output identik. Sediakan tabel provenance yang ditampilkan di UI (About modal atau panel) yang menyatakan secara jujur status tiap layer: road graph dan constraint sebagian nyata dari OSM, backbone network dan kapasitas sepenuhnya sintetis, tarif biaya ilustratif.

---

## 5. Spesifikasi modul

Lima modul engine, masing-masing memetakan ke satu metodologi. Tulis sebagai modul TypeScript murni yang testable, terpisah dari React.

### M1: Cost model sadar-metode (`analysis/cost-model.ts`)

Menutup gap tarif flat.

- `methodForEdge(edge, constraint): 'aerial' | 'underground' | 'boring'` menentukan metode konstruksi per edge dari highway tag dan constraint. Aturan default: jalan kecil bertiang cenderung aerial; menyeberang sungai, rel, atau jalan nasional cenderung boring; motorway atau trunk cenderung underground atau boring; `methodForce` dari constraint meng-override.
- `edgeCostIdr(lengthM, method, costMultiplier): number` menghitung biaya per edge sebagai `lengthM * ratePerMeter(method) * costMultiplier`.
- Rate per metode dapat dikonfigurasi. Rasio default berbasis FBA/Cartesian 2025 (lihat Bagian 9): aerial sebagai basis 1.0, underground sekitar 2.3, boring sekitar 3.5. Tambahkan modifier opsional: reuse konduit mengurangi biaya underground, make-ready menambah biaya aerial pada tiang sewa.
- Output rute membawa `methodBreakdown`: meter per metode (aerialM, undergroundM, boringM), sehingga estimasi dapat diuraikan, bukan satu angka gelap.

### M2: Constraint layer (`analysis/constraints.ts`)

Menutup gap ketiadaan kesadaran kendala.

- Bangun Flatbush index atas bounding box seluruh ConstraintPolygon (jumlah polygon kecil, query edge banyak, sehingga index wajib agar cepat).
- `classifySegment(edge): { severity, methodForce, costMultiplier }` melakukan query index untuk kandidat polygon, lalu uji intersect presisi (Turf), lalu ambil severity terketat. Aturan agregasi: hard mengalahkan soft; antar soft ambil multiplier tertinggi dan methodForce terketat (boring lebih ketat dari underground).
- Edge dengan severity hard diberi cost sentinel sangat besar (mis. 1e15) yang diperlakukan sebagai tak terhingga oleh pathfinder, sehingga rute otomatis memutar. Edge soft diberi methodForce dan multiplier yang masuk ke M1.

### M3: Cost-weighted A\* (`analysis/routing.ts`)

Menutup gap optimalitas pathfinding yang tidak transparan.

- Graph ngraph di atas road graph, bobot edge sama dengan biaya dari M1 yang sudah memasukkan M2.
- A\* dengan heuristic yang admissible. Penting untuk kebenaran: karena bobot adalah biaya (bukan jarak), heuristic harus merupakan batas bawah biaya tersisa, bukan jarak tersisa. Gunakan `haversine(node, target) * rateMinimum` sebagai heuristic, dengan `rateMinimum` adalah rate metode termurah (aerial). Ini menjamin A\* mengembalikan jalur biaya-minimum, bukan sekadar jalur pendek.
- Output `RoutedPath`:

```ts
interface RoutedPath {
  geometry: GeoJSON.LineString;
  lengthM: number;
  totalCostIdr: number;
  methodBreakdown: { aerialM: number; undergroundM: number; boringM: number };
  detourRatio: number;          // lengthM dibagi jarak garis lurus
  flags: {
    reroutedAroundConstraint: boolean;
    noValidPath: boolean;       // true bila tidak ada jalur valid sama sekali
  };
}
```

- `detourRatio` adalah proksi seberapa terbatas koridornya. `noValidPath` adalah sinyal feasibility eksplisit, bukan diam-diam mengembalikan angka. Engine ini dipakai untuk segmen akses baru dan untuk men-generate geometri segment backbone sintetis.

### M4: Pemilihan node berbasis biaya E2E (`analysis/node-selection.ts`)

Ini bagian algoritmik baru utama. Menutup gap pemilihan node berbasis jarak semata, sekaligus menghasilkan dua estimasi yang berparalel dengan desk survey.

- `findCandidates(point, siteTypeFilter, radiusKm, limit): NodeCandidate[]` melakukan kNN spatial query (Flatbush atas node backbone) untuk titik A dan titik A' secara terpisah, menghasilkan dua daftar kandidat (Source dekat A, Destination dekat A'), menyerupai dua tabel pada desk survey. Tiap kandidat membawa air distance dan route distance.
- `evaluatePair(A, Si, Dj, Aprime): PairEvaluation` menghitung total biaya E2E untuk satu kombinasi:
  - Segmen akses A ke Si: rute via M3 di road graph, tarif akses baru (sadar metode dan constraint).
  - Segmen backbone Si ke Dj: rute via cost-weighted A\* di atas graph backbone existing, tarif reuse (lebih murah). Sertakan pengecekan kapasitas: bila ada segment pada jalur dengan spare strands nol, atau node dengan spare port nol, tandai `capacityStatus` infeasible atau tight, dan beri penalti atau kecualikan.
  - Segmen akses Dj ke A': rute via M3, tarif akses baru.
  - Total E2E sama dengan jumlah ketiga segmen.
- `rankAndSelect(...)` mengevaluasi seluruh kombinasi pasangan kandidat (jumlah kandidat kecil, mis. 3 sampai 5 per sisi, sehingga maksimal puluhan evaluasi, murah), lalu mengurutkan berdasarkan total biaya E2E, bukan jarak. Kembalikan daftar terurut plus kombinasi pemenang. Tunjukkan secara eksplisit bila pemenang biaya bukan kandidat terdekat.
- Output dua estimasi yang berparalel dengan desk survey:
  - Estimasi naive: rute jalan langsung A ke A' dikali tarif flat (worst case, mengabaikan infrastruktur existing).
  - Estimasi tersegmentasi: hasil kombinasi pemenang (akses baru plus backbone reuse), kini sadar metode dan constraint, dengan method breakdown dan flag kapasitas.

```ts
interface NodeCandidate {
  node: BackboneNode;
  airDistanceM: number;
  routeDistanceM: number;
  // tambahan dibanding desk survey:
  e2eCostIdr: number;            // diisi setelah evaluasi pasangan
  accessCostIdr: number;
  backboneCostIdr: number;
  capacityStatus: 'ok' | 'tight' | 'none';
  methodBreakdown: { aerialM: number; undergroundM: number; boringM: number };
  flags: { reroutedAroundConstraint: boolean; noValidPath: boolean };
}
```

### M5: Optimasi cluster (`analysis/clustering.ts`)

Menutup gap perhitungan per-order yang independen.

- Input mode batch: beberapa titik permintaan baru pada satu area (pengguna menaruh beberapa titik di peta atau memuat contoh).
- Recursive capacity-aware k-means (port dari proyek terdahulu): bila sebuah cluster melebihi kapasitas port titik distribusi (mis. 8 atau 16) atau melebihi radius (mis. 300 m), pecah lagi, rekursi hingga seluruh cluster memenuhi dua batasan. Snap centroid tiap cluster ke node jalan valid yang tidak berada di hard-block. Validasi jarak drop tiap titik.
- Output per cluster: satu titik distribusi bersama, N drop pendek, dan satu feeder ke backbone terdekat via M3. Hitung dan tampilkan perbandingan: total biaya solusi cluster bersama versus total biaya bila tiap permintaan dibangun akses independen. Selisihnya adalah demonstrasi penghematan capex.
- Catatan upgrade (jangan diimplementasikan pada prototype, cukup dokumentasikan di kode sebagai komentar): metode rigor adalah constrained k-means via min-cost-flow (formal: capacitated facility location problem, NP-hard). Recursive split cukup untuk prototype.

---

## 6. Orkestrasi dan Web Worker

- Seluruh komputasi berat (build graph, routing, evaluasi pasangan node, clustering) berjalan di Web Worker via Comlink agar UI tidak freeze.
- Dua mode orkestrasi: mode per-order (single A ke A') dan mode batch (cluster). Keduanya memanggil engine yang sama.
- `analysis/pipeline.ts` mengorkestrasi alur per-order: geocode atau ambil koordinat, cari kandidat, evaluasi pasangan, rank, hasilkan dua estimasi. `workers/analysis.worker.ts` membungkus pipeline via Comlink.

---

## 7. UI dan UX

Sengaja berparalel dengan tata letak desk survey agar VP langsung mengenali, lalu menonjolkan kelima perbedaan.

### 7.1 Layout per-order (tampilan utama)

- Panel input: alamat atau lat/long untuk titik A dan titik A' (A' opsional), filter Site Type (P0 Hub, DWDM, Metro-E, FO Hub), radius (km), limit. Sama persis dengan mental model desk survey.
- Dua tabel kandidat berdampingan: Source Node (dekat A) dan Destination Node (dekat A'). Kolom dasar sama dengan desk survey (air distance, route distance, Site ID, Site Name, koordinat). Tambahkan kolom pembeda yang menonjol: **Estimasi Biaya E2E** dan **Status Kapasitas**. Default urutkan berdasarkan biaya E2E, bukan jarak, dan tandai secara visual bila kandidat termurah bukan yang terdekat.
- Panel perbandingan estimasi: dua kartu berdampingan, Estimasi Naive (A ke A' langsung, tarif flat) versus Estimasi Tersegmentasi (akses baru plus backbone reuse). Pada kartu tersegmentasi, tampilkan method breakdown (berapa meter aerial, underground, boring), flag constraint (apakah rute memutar menghindari kendala), detour ratio, dan status kapasitas. Satu bar chart Recharts kecil membandingkan total kedua estimasi.
- Peta Leaflet: tampilkan node backbone dengan ikon per Site Type (legend P0 Hub, DWDM, Metro-E, FO Hub, sama dengan desk survey). Toggle layer constraint (poligon kendala terlihat). Highlight jalur pemenang (akses ke source, backbone path, akses dari destination). Saat ada rute memutar akibat hard-block, tunjukkan visual memutarnya. Anotasi target node terpilih dengan air distance dan road distance, menyerupai desk survey.

### 7.2 Tab batch (demonstrasi metodologi ke-5)

- Pengguna menaruh beberapa titik permintaan pada satu area, atau memuat contoh seeded.
- Tampilkan hasil clustering: titik distribusi bersama, drop, feeder. Tampilkan perbandingan biaya cluster bersama versus akses independen sebagai angka dan bar kecil.

### 7.3 Disiplin tampilan

- Tidak ada em dash pada teks UI.
- Tampilkan tabel provenance secara jujur (lihat 4.6) di About modal atau panel terpisah.
- Setiap angka biaya diberi catatan kecil bahwa tarif bersifat ilustratif.

---

## 8. Rencana bertahap

Bangun bertahap. Tiap fase punya deliverable dan kriteria penerimaan yang harus lulus sebelum lanjut. Commit di tiap akhir fase.

### Fase 0: Scaffold dan data
- Deliverable: proyek Vite + React + TS berjalan; struktur folder `src/{analysis,store,components,workers,data,types}`; konstanta bbox area studi; generator data (`scripts/gen:*`) untuk road graph, backbone sintetis, constraint; file statis ter-commit di `public/data/`.
- Kriteria penerimaan: `npm run dev` berjalan tanpa error; file data ter-generate dan terbaca; regenerasi menghasilkan output identik (deterministik).

### Fase 1: Engine port dan validasi (M1, M2, M3)
- Deliverable: modul cost-model, constraints, routing berfungsi sebagai TypeScript murni; unit test dasar untuk tiap modul.
- Kriteria penerimaan: routing antar dua titik mengembalikan RoutedPath dengan totalCostIdr, methodBreakdown, detourRatio yang masuk akal; rute yang melewati hard-block terbukti memutar (bukan menembus); edge soft-penalty terbukti menaikkan biaya; A\* terbukti memilih jalur biaya-minimum (uji kasus di mana jalur termurah lebih panjang dari jalur terpendek).

### Fase 2: Pemilihan node dan dua estimasi (M4)
- Deliverable: modul node-selection; pipeline per-order; output dua estimasi.
- Kriteria penerimaan: untuk satu pasang A dan A', sistem menghasilkan dua tabel kandidat, mengevaluasi seluruh kombinasi, dan mengurutkan berdasarkan biaya E2E; ada kasus uji yang menunjukkan kandidat termurah bukan yang terdekat; pengecekan kapasitas berfungsi (node atau segment tanpa spare ditandai); estimasi naive dan tersegmentasi keduanya keluar dengan angka yang konsisten.

### Fase 3: UI desk-survey dan peta
- Deliverable: layout per-order lengkap (panel input, dua tabel dengan kolom pembeda, panel perbandingan estimasi, peta dengan layer Site Type dan constraint).
- Kriteria penerimaan: alur lengkap dapat dijalankan dari input hingga peta; jalur pemenang ter-highlight; toggle constraint berfungsi; tampilan berparalel jelas dengan desk survey dan perbedaan menonjol secara visual; tidak ada freeze (komputasi di worker).

### Fase 4: Mode batch (M5)
- Deliverable: tab batch dengan clustering dan perbandingan biaya cluster versus independen.
- Kriteria penerimaan: beberapa titik permintaan menghasilkan cluster yang menghormati kapasitas dan radius; centroid ter-snap ke node valid; perbandingan biaya cluster bersama versus akses independen tampil dengan selisih yang jelas.

### Fase 5: Polish, kejujuran data, skrip demo
- Deliverable: tabel provenance di UI; catatan tarif ilustratif; pembersihan; README singkat cara menjalankan; skrip demo (Bagian 11).
- Kriteria penerimaan: seluruh kelima metodologi dapat ditunjukkan dalam satu alur demo tanpa error; provenance jujur tampil; tidak ada em dash pada teks UI.

---

## 9. Default cost model dan grounding

Rasio default berbasis Fiber Broadband Association / Cartesian, Fiber Deployment Cost Annual Report 2025 (dirilis awal 2026), data Amerika Serikat, sehingga absolut perlu kalibrasi ke konteks Indonesia. Yang transferable adalah struktur rasio, bukan angka rupiah.

- Aerial sebagai basis (faktor 1.0). Median deployment aerial sekitar 8 dolar per kaki.
- Underground sekitar 2.3 kali aerial (median underground sekitar 18 dolar per kaki). Pada area urban padat rasio dapat mendekati 3.5 kali (underground urban sekitar 23 dolar versus aerial sekitar 6,5 dolar per kaki).
- Boring (directional boring) sebagai metode underground termahal untuk penyeberangan, gunakan faktor sekitar 3.5 sebagai default konservatif untuk segmen penyeberangan.
- Modifier opsional: direct burial sekitar 40 persen lebih murah dari konduit baru; make-ready sekitar 20 persen dari biaya proyek; engineering dan permitting sekitar 12 persen. Modifier ini dapat dimasukkan sebagai adder level proyek bila ingin.
- Tarif akses baru lebih mahal dari tarif backbone reuse. Pada panel estimasi, akses memakai tarif baru, backbone existing memakai tarif reuse yang lebih rendah, menyerupai pembedaan pada desk survey.

Seluruh rate diekspos sebagai konstanta konfigurasi di satu tempat (`config/rates.ts`) agar mudah dikalibrasi.

---

## 10. Kejujuran data dan disclaimer

Pertahankan disiplin provenance proyek terdahulu. Tampilkan tabel yang menyatakan status tiap layer secara terbuka:

| Layer | Status | Sumber |
|---|---|---|
| Road graph dan jalan | Nyata (derived) | OpenStreetMap |
| Constraint (sungai, rel, tol) | Nyata (derived) | OSM tags dan buffer |
| Constraint (zona terbatas) | Aproksimasi | Indikatif |
| Backbone network dan node | Sintetis | Seeded RNG |
| Kapasitas (spare strand, spare port) | Sintetis | Seeded RNG |
| Tarif biaya | Ilustratif | Rasio FBA/Cartesian 2025 |

Posisi jujur yang harus tersampaikan: pipeline menerima sumber data apa pun. Begitu data jaringan dan kapasitas nyata operator dimasukkan, engine yang sama langsung memberi hasil nyata. Yang dibuktikan prototype ini adalah metodologi dan kebenaran algoritmik, bukan angka final.

---

## 11. Skrip demo untuk VP

Alur tunggal yang menunjukkan kelima metodologi secara berurutan:

1. Masukkan titik A (mis. sebuah alamat di Cilandak) dan titik A' (mis. sebuah alamat di Bintaro), filter Site Type FO Hub. Tunjukkan dua tabel kandidat muncul, menyerupai desk survey.
2. Tunjukkan kolom Estimasi Biaya E2E dan urutan berdasarkan biaya, lalu tunjukkan satu kasus di mana node termurah bukan yang terdekat (metodologi 3).
3. Buka panel perbandingan estimasi: tunjukkan estimasi naive versus tersegmentasi, lalu uraikan method breakdown pada kartu tersegmentasi (metodologi 1).
4. Pada peta, aktifkan layer constraint, lalu tunjukkan satu rute yang memutar menghindari hard-block, dengan detour ratio dan flag (metodologi 2 dan 4). Tunjukkan pula satu kasus noValidPath bila node dipaksa ke area terkurung.
5. Tunjukkan satu kandidat dengan Status Kapasitas tight atau none untuk memperlihatkan validasi kapasitas (bonus, menjawab gap kapasitas yang memang butuh data nyata).
6. Pindah ke tab batch: taruh beberapa permintaan berdekatan, tunjukkan clustering menjadi satu titik distribusi bersama, dan tunjukkan selisih biaya cluster bersama versus akses independen (metodologi 5).

Tutup dengan satu kalimat: ini bukti metodologi di atas data sintetis dan graph nyata OSM, siap dikalibrasi ke data internal bila disetujui.

---

## 12. Catatan teknis penting

- **Admissibility heuristic A\*.** Karena bobot edge adalah biaya, bukan jarak, heuristic harus batas bawah biaya tersisa. Gunakan jarak garis lurus dikali rate termurah. Bila ini diabaikan dan heuristic memakai jarak mentah pada graph berbobot biaya, optimalitas tidak terjamin. Ini wajib benar.
- **Validasi kapasitas.** Spare strand dan spare port adalah kunci yang membedakan "jalur ada secara fisik" dari "jalur dapat dipakai". Sediakan field dan cek sederhananya pada prototype. Pada produksi, field ini diisi dari asset database nyata.
- **Constrained k-means sebagai upgrade.** Recursive split cukup untuk prototype. Untuk rigor, dokumentasikan bahwa metode formalnya adalah constrained k-means via min-cost-flow (capacitated facility location, NP-hard).
- **Jalur produksi routing.** Untuk produksi, constraint sebagai hard-block paling tepat diimplementasikan dengan routing engine yang mendukung exclude_polygons natif dan costing per-request (Valhalla), menggantikan ngraph client-side. Dokumentasikan ini sebagai upgrade path, tidak diimplementasikan pada prototype.
- **Pemisahan engine dari React.** Tulis seluruh modul `analysis/*` sebagai TypeScript murni tanpa dependensi React, agar testable dan agar dapat dipindahkan ke konteks lain (mis. backend) tanpa perubahan.

---

## 13. Referensi best practice

- Fiber Broadband Association dan Cartesian, Fiber Deployment Cost Annual Report 2025 (dirilis awal 2026). Sumber rasio cost model (aerial, underground, boring, make-ready, permitting).
- FiberQ GPON FTTH End-to-End Workflow Guide. Pemodelan topologi feeder, distribution, drop dengan splitter ratio, dan struktur node serta segment.
- Constrained K-Means Clustering (Bradley, Bennett, Demiriz, Microsoft Research) dan implementasi min-cost-flow (mis. k-means-constrained). Dasar capacity-aware clustering yang rigor.
- Literatur capacitated facility location problem. Kerangka formal untuk penempatan titik distribusi dengan batas kapasitas.
- Valhalla routing engine, fitur exclude_polygons dan dynamic per-request costing. Jalur produksi untuk constraint-aware routing.
- pgRouting dan PostGIS. Jalur produksi untuk graph jaringan berbasis database, menggantikan ngraph client-side.
- Studi penempatan ODP berbasis K-means pada konteks FTTH Indonesia. Validasi pendekatan clustering untuk titik distribusi.
