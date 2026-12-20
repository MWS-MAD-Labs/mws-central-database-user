# Application Access: panduan integrasi aplikasi

> Aturan (apa yang wajib) ada di [access-standard.md](access-standard.md). Urutan kerja dari awal ada di [sso-integration-guide.md](sso-integration-guide.md). Dokumen ini adalah referensi API dan operasi Central.

Untuk tim yang menghubungkan aplikasi (Hub, Daily Check-in, Exima, atau aplikasi baru) ke registry role di Central. Fitur ini ada di branch `feat/role-registry`.

## Cara menambah aplikasi baru

Semua dari UI Central (Super Admin), tanpa deploy:

1. Application Access, Add application. Isi Application ID: huruf kecil, angka, `-` dan `_` (spasi otomatis jadi `_`). Contoh `exima`.
2. Buka aplikasinya, tab Roles. Tambah role dengan key `UPPER_SNAKE` (contoh `STORE_ADMIN`), label, dan permission. Dua role aktif dalam satu aplikasi tidak boleh punya permission yang persis sama. Urutan role berarti tertinggi dulu.
3. Tab Access. Buat group: siapa saja (audience, unit, level, posisi) yang mendapat role apa. Exception memberi satu orang role lain di dalam scope sebuah group.
4. Catat Organization ID aplikasi (klik untuk menyalin). Aplikasi menyimpannya sebagai penanda bahwa data berasal dari Central yang benar.
5. Beri aplikasi token API client dengan scope `application_entitlements:read`.

## Contoh scope untuk murid

- Hanya murid Junior High: group dengan audience Students, unit Junior High, lalu pilih role. Murid dicocokkan lewat unit gradenya, jadi murid Elementary dan semua karyawan tidak tercakup.
- Hanya murid Elementary: sama, unit Elementary.
- Semua murid aktif: audience Students, unit dibiarkan All.
- Karyawan dan murid bersama: buat dua group dengan role yang sama, satu untuk Employees dan satu untuk Students. Group tunggal untuk keduanya tidak bisa dibuat lagi karena murid tidak punya posisi dan level, sehingga scope-nya tidak bisa dibuat jujur. Group gabungan lama tetap berjalan dan sebaiknya dipecah.

Group murid hanya menerima unit yang punya grade (Kindergarten, Elementary, Junior High). Unit seperti MAD Lab tidak punya murid, jadi tidak ditawarkan dan ditolak server dengan pesan `Unit "MAD Lab" has no students`.

## Lookup

`GET /api/internal/application-entitlements/lookup?person_id=<id>&application_id=<id>` dengan `Authorization: Bearer <token>`.

Hub atau aplikasi yang perlu memeriksa beberapa aplikasi untuk satu orang memakai
`POST /api/internal/application-entitlements/lookup-batch` agar tidak membuat satu
request per kartu:

```json
{
  "person_id": "<person-id>",
  "application_ids": ["hub", "exima", "daily-checkin"]
}
```

Maksimal 50 application ID unik. Respons `data` hanya berisi entitlement aktif;
aplikasi yang tidak memberi akses tidak muncul dalam array.

Urutan deploy: **Central dulu, baru aplikasi yang memakai endpoint ini.** Aplikasi yang
dideploy lebih dulu mendapat 404 dari Central yang lama. Hub lalu memeriksa satu per satu
secara bersamaan (sampai 50 request sekaligus), tepat pola yang membuat rate limit
terlampaui saat banyak orang masuk.

Respons 200:

```
{
  "data": {
    "id": "<uuid>" atau "group:<ruleId>",
    "person_id": "...",
    "application_id": "exima",
    "organization_id": "org_exima_ab12cd",
    "role": "STORE_ADMIN",
    "permissions": ["store.use", "app.admin"],
    "scope_unit_ids": ["<unitId>"],
    "version": 3,
    "is_active": true,
    "granted_at": "...",
    "updated_at": "...",
    "is_default": true
  }
}
```

`is_default` hanya ada bila aksesnya berasal dari group. 404 berarti orang itu tidak punya akses aktif (tidak tercakup group, atau diblokir).

`scope_unit_ids` adalah unit yang dijangkau role orang itu, dipilih admin di exception (lihat AS-8). Kosong berarti unit orang itu sendiri. Akses dari group selalu kosong. Cocokkan dengan `unit_id` di `/api/internal/employees`, bukan nama unit.

Permission yang mempunyai `unit_assignment` tidak dikirim sebagai permission global pada entitlement. Assignment Unit menjadi satu-satunya sumber permission scoped tersebut. Karena itu seorang Admin global dapat sekaligus menjadi Manager hanya pada MAD Lab tanpa membuat role gabungan atau memperluas Manager ke seluruh organisasi.

Aplikasi mendeklarasikan responsibility Unit di manifest permission:

```json
{
  "key": "proofpoint.manager",
  "description": "Manage ProofPoint work within selected Units",
  "requires": ["proofpoint.access"],
  "unit_assignment": {
    "scope": "unit",
    "label": "Managers",
    "mode": "explicit",
    "exclusive_group": "proofpoint.department_role"
  }
}
```

`mode: explicit` dapat diubah admin dari tab Department Assignments. `mode: derived_home_unit` hanya ditampilkan dan dihitung dari Unit employee. Permission dalam `exclusive_group` yang sama saling menggantikan untuk orang dan Unit yang sama.

## Directory unit organisasi

Aplikasi yang menyimpan proyeksi struktur organisasi membaca semua unit lewat
`GET /api/internal/organization-units` dengan scope `employees:read`. Daftar ini
tetap memuat unit yang belum mempunyai karyawan aktif. Gunakan id sebagai identitas
tetap; nama boleh berubah.

`GET /api/internal/organization-units/version` mengembalikan `{ key, total }`.
Key berubah ketika unit ditambah, diganti nama, atau dihapus, sehingga aplikasi
tidak perlu membaca ulang seluruh daftar pada setiap polling.

## Data Learnspace

Central menyediakan profil integrasi `learnspace` dengan scope data yang diperlukan
untuk reporting akademik dan student support. Endpoint berikut memakai paging yang
sama (`page`, `size`, respons `data` dan `paging`):

- `GET /api/internal/pc-activity-rooms` dengan `pc_activity_rooms:read` memberi room Passion Connection, periode akademik, dan mentor.
- `GET /api/internal/pc-assignments` dengan `pc_assignments:read` memberi placement siswa ke room, status, dan tanggalnya.
- `GET /api/internal/iep-catalog` dengan `iep_catalog:read` memberi item katalog IEP aktif yang dikelola di Central.

ID pada ketiga endpoint adalah identitas Central yang stabil. Learnspace tidak boleh
membuat ulang ID atau menganggap nama sebagai identitas.

## Assignment role per Unit

Aplikasi yang mempunyai role kontekstual membaca
`GET /api/internal/application-entitlements/unit-assignments?application_id=<id>`
dengan scope `application_entitlements:read`.

```json
{
  "success": true,
  "data": [
    {
      "person_id": "<personId>",
      "unit_id": "<unitId>",
      "permission_key": "proofpoint.manager"
    }
  ],
  "managed": [
    {
      "unit_id": "<unitId>",
      "permission_key": "proofpoint.manager"
    }
  ]
}
```

`data` hanya berisi assignment efektif milik orang yang masih mempunyai akses aktif ke aplikasi. `managed` menandai daftar Unit dan permission
yang sudah dikelola eksplisit, termasuk daftar kosong. Bila satu pasangan ada di
`managed`, aplikasi MUST memperlakukan `data` sebagai daftar lengkap untuk
pasangan itu dan tidak menghidupkan kembali fallback lokal.

Assignment yang kehilangan application access atau permission manifest tetap disimpan untuk audit, tetapi tidak muncul pada directory efektif. Jika access diberikan kembali dan manifest masih valid, assignment kembali efektif.

## Arti `version`

- Akses dari exception (id berupa uuid): penghitung kecil yang naik tiap perubahan role, permission, unit, atau status.
- Akses dari group (id berawalan `group:`): detik-epoch saat role atau group terakhir berubah. Naik bila role, permission, atau group berubah, dan tidak berubah selama tidak ada perubahan. Mengubah urutan role atau label juga menaikkannya.
- Jangan membandingkan `version` antar `id` yang berbeda. Orang yang berpindah dari exception ke group, atau sebaliknya, mendapat `id` baru dengan nilai `version` dari skala lain. Bandingkan hanya bila `id` sama.

## Aturan untuk aplikasi penerima

Diatur di [access-standard.md](access-standard.md): AS-2 (hanya permission), AS-10 (menerima entitlement, `organization_id`, 404), dan AS-11 (kesegaran dan pencabutan). Urutan menambah permission: tambahkan di aplikasi, deploy, sinkron, baru pakai di role Central (AS-14).

## Role atau permission

Yang berwenang adalah `permissions` (AS-2). Field `role` hanya key stabil (`UPPER_SNAKE`, huruf besar kecil dibedakan) untuk tampilan atau pencatatan; label role tidak dikirim. Role juga punya audience (Employees, Students, atau keduanya), dan group murid hanya bisa memakai role yang mengizinkan murid.

Contoh kode: Hub di `backend/src/lib/hub-access-gate.ts` (`userHasHubPermission`) dan `lib/admin-access.ts`. Daily Check-in memakai `PERMISSION_SET`.

## Exception untuk murid

Group karyawan selalu boleh punya exception. Group murid hanya bila "Allow Exceptions" dicentang di form group, untuk kebutuhan seperti ketua kelas yang butuh role lain dari murid lainnya.

- Murid yang aktif dan tercakup group itu bisa diberi role lain lewat Add Exception, atau diblokir lewat pilihan Blocked. Daftar pilihannya memuat NIS, grade, dan kelas, dengan filter grade dan kelas tahun berjalan.
- Role exception murid harus yang "untuk murid" (kotak Students di role) dan berbeda dari role group.
- "Allow Exceptions" tidak bisa dimatikan selagi ada murid yang punya exception di group itu. Hapus exception-nya dulu.
- Lookup untuk murid memakai aturan yang sama dengan karyawan: baris exception menang atas group, baris tidak aktif berarti ditolak.

Intern tidak termasuk Application Access. Intern adalah catatan tersendiri tanpa Person, jadi tidak tercakup group dan tidak bisa diberi exception atau login Hub.

## Memblokir satu orang

Orang yang aksesnya datang dari group bisa diblokir tanpa mengganti role mereka: di kartu Exceptions pilih Add Exception, ubah "Add As" menjadi Blocked, centang orangnya, lalu Block Access. Central menyimpan satu baris entitlement tidak aktif dengan role yang diberikan group, dan baris tidak aktif selalu menang atas group, jadi lookup mengembalikan tidak ada akses. Orang itu tampil di daftar exception dengan status Blocked dan lencana merah "Blocked" di ringkasan. Unblock mengembalikannya ke akses group (atau ke role exception-nya), dan Remove menghapus barisnya. Hanya orang yang tercakup group yang bisa diblokir.

### Aksi pada baris exception

| Baris | Unblock | Remove |
| --- | --- | --- |
| Exception aktif | tidak ada | Remove Exception: orang kembali ke role group |
| Exception yang diblokir (role berbeda dari group) | Exception aktif lagi dengan role-nya | Remove Exception: exception hilang, blokir hilang, orang kembali ke role group |
| Blokir murni dari group (role sama dengan group) | Baris dihapus, orang kembali ke akses group | tidak ditampilkan, hasilnya sama dengan Unblock |
| Akses lama yang tidak tercakup group ("Other Access") | tidak ada | Remove Access: orang kehilangan akses, tidak ada yang menggantikan |

Jadi Remove tidak pernah memutus akses orang yang masih tercakup group. Untuk memblokir lagi gunakan Block Access (pada exception aktif) atau Add Exception dengan pilihan Blocked. Memberi akses kepada orang yang tidak tercakup group mana pun dilakukan dengan memperluas scope sebuah group.

## Mengganti key role

Label role bisa diganti kapan saja dari halaman Edit. Key (`STAFF`) tidak ikut berubah, karena key disimpan di setiap entitlement orang dan di role bawaan setiap group. Bila key itu sendiri yang perlu berubah, Super Admin memakai **Change Key** di halaman Edit role: semua entitlement dan group (aktif maupun tidak) pindah ke key baru dalam satu langkah, versi entitlement naik, dan perubahan tercatat di audit log dengan key lama dan jumlah yang ikut pindah. Key baru harus UPPER_SNAKE dan belum dipakai role lain di aplikasi itu. Aplikasi membaca role sebagai teks dari Central dan memperbarui salinannya pada lookup berikutnya (sekitar satu menit). Akses ditentukan permission, bukan nama role, jadi tidak ada yang bertambah atau berkurang.

## Menghapus role

Role bisa dihapus dari tab Roles (Delete, Super Admin saja) hanya bila tidak pernah dirujuk: tidak ada orang yang pernah memegangnya (termasuk yang aksesnya sudah dicabut) dan tidak ada group yang memberikannya (termasuk yang dimatikan). Selain itu Central menolak dengan hitungannya, dan jalannya adalah memindahkan orang lewat Change Role atau group lewat Edit Group, atau cukup menonaktifkan role itu. Urutan role dirapatkan kembali setelah hapus dan penghapusan tercatat di audit log.

## Mendaftarkan permission

Role di Central hanya boleh membawa permission yang sudah didaftarkan untuk aplikasinya. Permission yang tidak dikenal ditolak saat role dibuat atau diubah (`Permission "x" is not registered for <app>`), jadi salah ketik tidak lolos diam-diam.

Daftar permission dimiliki aplikasi. Tulis sebagai satu konstanta di kode (contoh Exima: `APP_PERMISSIONS`), pakai konstanta yang sama untuk menjaga rute, tab dan API, lalu kirim ke Central setiap deploy:

```
PUT /api/internal/application-permissions/<application_id>
Authorization: Bearer <token API client aplikasi>
{ "permissions": [{ "key": "pos.checkout", "description": "Opens the cashier tab" }] }
```

- Token harus dari API client yang profilnya sama dengan `<application_id>` dan punya scope `application_permissions:write`.
- Key baru harus berformat `domain.aksi` (AS-3): huruf kecil, kata dipisah `-`, tingkat dipisah titik, paling panjang 64 karakter, misalnya `work-order.create` atau `scope.grade`. Key baru yang menyimpang ditolak dengan 400 yang menyebut key-nya. Key yang sudah terdaftar sebelum aturan ini tetap diterima, ditandai `standard_key: false` (badge Old Format di tab Permissions) dan dilaporkan di `legacy_keys` pada respons sinkron, sampai diganti nama dengan alur tambah-pindah-hapus.
- Kirim daftar lengkap. Yang baru didaftarkan, yang hilang dari daftar ditandai dropped (tidak dihapus), yang muncul lagi dihidupkan kembali. Mengirim ulang daftar yang sama aman.
- Role lama tetap boleh membawa permission yang sudah dropped dan tetap bisa disimpan. Role baru tidak bisa memilihnya. Tab Permissions di halaman aplikasi menunjukkan permission mana yang dropped dan berapa role yang masih membawanya.
- Sebelum aplikasi pernah mengirim daftar, permission bisa ditambah dari form role di Central. Setelah itu penambahan manual ditolak, permission baru datang dari kode aplikasi.
- Jadikan langkah ini bagian dari deploy dan buat deploy gagal bila panggilannya gagal. Tambahkan test di aplikasi yang memastikan daftar di kode sama dengan yang dikirim.
- Untuk membandingkan sebaliknya, `GET /api/internal/application-permissions/<application_id>/usage` (scope `application_entitlements:read`) mengembalikan permission yang dibawa role aktif. Aplikasi bisa memeriksa tidak ada yang tidak dikenal kodenya.

### Permission yang butuh permission lain

Permission bisa menyebut permission lain yang harus menyertainya lewat `requires`, misalnya mengelola barang butuh bisa membuka tab barangnya:

```
{ "permissions": [
  { "key": "inventory.read", "description": "Opens the inventory tab" },
  { "key": "inventory.manage", "description": "Adds, edits and deletes items", "requires": ["inventory.read"] }
] }
```

- Central menolak role yang membawa `inventory.manage` tanpa `inventory.read`, dan form role mencentang yang dibutuhkan secara otomatis. Berlaku juga lewat rantai (`a` butuh `b`, `b` butuh `c`).
- Isi `requires` harus ada di daftar yang sama, tidak boleh menunjuk dirinya sendiri atau membentuk lingkaran. Daftar yang melanggar ditolak seluruhnya.
- Role lama yang sudah ada tidak diputus. Bila daftar baru menambah `requires`, role yang kurang ditandai "Missing ..." di tab Roles, label dan audience-nya masih bisa diubah, tetapi mengubah daftar permission-nya harus lengkap.
- `requires` hanya menutup kombinasi yang tidak masuk akal di Central. Aplikasi tetap menjaga di server: tiap endpoint memeriksa permission aksinya sendiri (CRUD memeriksa `manage`), dan menyembunyikan tab di UI bukan penjagaan.

### Menjalankan sinkron

Jalankan sebagai langkah deploy yang gagal-keras, bukan di dalam boot aplikasi (Central yang mati tidak boleh menahan aplikasi start, dan beberapa instance tidak perlu mengirim bersamaan). Hub sudah punya contohnya: `bun run permissions:sync` dan `bun run permissions:check` (`backend/scripts/sync-permissions.ts`). Aplikasi lain memakai `CentralDataClient` dari `mws-central-auth/data-client`: `publishPermissions`, `listRegisteredPermissions`, `permissionUsage`, dan `comparePermissions` untuk mode check.

- `check` tidak menulis apa pun dan gagal bila role aktif membawa permission yang tidak dikenal kode, `requires` berbeda, atau kode kehilangan permission yang masih terdaftar. Jalankan di CI.
- Respons sinkron menyebut `affected_roles`, yaitu role aktif yang masih membawa permission yang baru dihapus dari daftar. Cetak sebagai peringatan keras.
- Daftar yang menghapus lebih dari separuh permission yang pernah dikirim ditolak (409) kecuali `confirm_removals: true`, supaya daftar yang terpotong tidak lolos diam-diam.
- Sinkron untuk satu aplikasi bergantian (dikunci), jadi dua deploy sekaligus tidak bertabrakan.
- Token hanya boleh dari API client berprofil sama dengan aplikasinya. Membaca daftar terdaftar dan pemakaian role juga dibatasi begitu.

Menghapus permission dilakukan dua rilis: pindahkan role ke permission yang baru di Central, baru hapus dari kode. Permission yang dihapus dari daftar ditandai dropped, tidak memutus role yang membawanya, tetapi aplikasi mengabaikannya. Rollback aplikasi ke versi lama menandai permission barunya dropped saat deploy sinkron berikutnya, role tidak putus, dan deploy ulang menghidupkannya kembali.

Aplikasi yang menolak permission asing (Daily Check-in memeriksa `PERMISSION_SET`): sampai skrip sinkronnya ada, permission yang ditambah manual di Central harus persis sama dengan daftar di kodenya.

Mengganti nama permission: tambah yang baru di kode dan deploy, pindahkan role ke yang baru di Central, lalu hapus yang lama dari kode. Contoh Exima: Cashier membawa `pos.checkout` dan Resource membawa `inventory.export`, dan middleware Exima memetakan rute ke permission itu.

## Lewat Hub

Di layar admin Hub, isi kolom Central entitlement app id pada entri aplikasi dengan Application ID di Central. Setelah terisi, Launch ditolak bila orang itu tidak punya akses aktif di Central, dan `role`, `permissions`, `version`, `organization_id` ikut di token SSO. Kolom kosong berarti Hub tidak memeriksa akses Central untuk aplikasi itu.

Checklist sebelum mengisi kolom itu untuk aplikasi yang sudah berjalan:

1. Role, permission, dan group aplikasi itu sudah benar di Central.
2. Env Organization ID di aplikasi sama dengan Organization ID di Central.
3. Semua permission pada role sudah dikenal aplikasi.
4. Aplikasi tidak menolak `version` yang lebih kecil bila `id` berubah.
5. Coba Launch dengan akun group, akun exception, dan akun tanpa akses di staging.

## Cookie sesi bersama

Aplikasi yang membaca sesi Hub (`session_mode` SHARED) mencari cookie access token di domain induk. Nama cookie itu diatur satu kali di setelan Hub di Central (Application Access, Hub, Sign-in, Access Cookie Name), bawaannya `hub_at`. Central menulis nama yang sama ke `.env` Hub dan ke `.env` setiap aplikasi sesi bersama sebagai `HUB_ACCESS_COOKIE_NAME`, jadi aplikasi cukup menyalin `.env` seperti biasa. Aplikasi sesi relay tidak mendapat baris itu.

Staging dan production yang berbagi domain induk tidak boleh memakai nama yang sama, karena cookie yang satu menimpa yang lain. Beri Hub staging nama lain (misalnya `hub_at_stg`) di Central staging, lalu salin env yang baru.

Dari `mws-central-auth` 0.10, paket menentukan nama cookie sendiri, dengan urutan ini:

1. `cookieName` di opsi `createHubSession`, bila diberikan.
2. `HUB_ACCESS_COOKIE_NAME` dari env (baris yang dibuat Central).
3. Jawaban Hub di `GET /.well-known/hub-config` (`access_cookie_name`), ditanya pada request pertama dan diingat 10 menit. Hub yang tidak menjawab dicoba lagi semenit kemudian.
4. `hub_at`.

Jadi aplikasi starter yang menyalin `.env` dari Central otomatis benar, dan aplikasi tanpa baris itu mengikuti Hub. Yang diambil dari Hub hanya nama cookie. Audience dan issuer tetap ditentukan aplikasi (`mws-apps`, `mws-hub`), karena itu aturan siapa yang dipercaya. Di production discovery hanya lewat https. `readCookie` bersifat sinkron dan memakai nama yang sudah diketahui, jadi aplikasi yang bergantung pada jawaban Hub bisa memanggil `await hub.ready()` saat start. `createHubSession` dibuat satu kali dan dipakai ulang, supaya jawaban Hub diingat.

Versi paket sebelum 0.10 tidak membaca env itu. Aplikasi seperti itu harus meneruskannya sendiri, atau naik versi:

```ts
createHubSession({ hubBaseUrl: process.env.HUB_BASE_URL!, cookieName: process.env.HUB_ACCESS_COOKIE_NAME });
```

Bahayanya hanya bila nama di Hub diganti sementara ada aplikasi yang belum menerimanya (versi lama tanpa baris env): aplikasi terus mencari `hub_at`, tidak menemukan sesi, dan mengirim orang kembali ke Hub. Halaman setup aplikasi sesi bersama memberi catatan bila Hub tidak memakai `hub_at`. Di langkah alamat Hub dan di kartu setelan Hub (Check Hub), Central bertanya ke Hub yang sedang berjalan dan memberi peringatan bila nama yang dilaporkan Hub berbeda dari setelan di Central. Hub tanpa endpoint itu (versi lama) tidak dianggap salah, hanya dicatat belum melaporkan namanya. Central tetap tidak bisa melihat env aplikasi yang berjalan.

Alternatif lain untuk staging: domain terdaftar sendiri, sehingga nama bawaan cukup.
