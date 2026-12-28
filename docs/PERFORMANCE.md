# V2 · Kadr sürəti və yükləmə

28 dekabr 2026 · Windows, Chrome 159.0.8154.113, GeForce RTX 5060 Ti, Intel Core i5-14400F, 32 GiB RAM. Playwright ayrıca Chrome profillərində Vite inkişaf versiyasını işlətdi. Pəncərə 1440 × 900, cihazın piksel nisbəti 1 idi.

## Beş qrafika profili

Hər rejimdə Balaxanı üzərində havada dayanmış əjdaha eyni nöqtəyə baxır. Yük sınağında kameranın qarşısına əlavə 28 neft quyusu, səkkiz yanan zəfəran və səkkiz donmuş buğda sahəsi yerləşdirilir. Qalalar dondurulur, partlayışlar təkrarlanır. Profil keçidindən sonrakı ilk 30 kadr intervalı ayrıca ölçülür. Cədvəldə səhnə sabitləşəndən sonra 2 saniyə ərzində alınan orta kadr sürəti göstərilir.

| Profil | Render ölçüsü | WebGPU FPS | WebGPU yükdə | WebGL 2 FPS | WebGL 2 yükdə | Ən yüksək p95, ms | Ən çox çəkim çağırışı |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Low | 993 × 621 | 158 | 156,12 | 185,55 | 159,11 | 10,1 | 121 |
| Medium | 1224 × 765 | 166,6 | 154,62 | 167,5 | 144,14 | 10,1 | 148 |
| High | 1440 × 900 | 137,66 | 112,94 | 123,19 | 108,5 | 15 | 167 |
| Ultra | 1800 × 1125 | 140 | 118,21 | 80,3 | 122,69 | 24,9 | 246 |
| Megacook | 2160 × 1350 | 137,82 | 105,74 | 72,27 | 59,35 | 20,2 | 255 |

## High profilində hərəkətli səhnələr

Başlanğıc mövqeyini və idarəetməni skript seçir. Hər səhnə üçün 650 ms hazırlıqdan sonra 3 saniyə ölçülür. Sınaq körpünün mərkəzi tağından keçidi, aktiv alovu və yarışın ilk keçidini də yoxlayır.

| Səhnə | WebGPU FPS | WebGL 2 FPS | WebGPU p95, ms | WebGL 2 p95, ms | WebGPU ən uzun, ms | WebGL 2 ən uzun, ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Körpünün altından uçuş | 134,33 | 94,51 | 10,1 | 20 | 15 | 35 |
| Fasiləsiz alov | 136,11 | 125,46 | 10,1 | 10,1 | 10,1 | 15,1 |
| Xəzər yarışı | 107,98 | 110,31 | 10,1 | 14,9 | 70 | 69,9 |

## Başlanğıc və profil dəyişməsi

| Rejim | Başla düyməsindən oyun ekranınadək, ms | Hazır proqram sayı | İlk 30 intervalda pik, ms | Sabit səhnələrdə pik, ms | Three.js pik yaddaşı, MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| WebGPU | 8850 | 165 | 50,1 | 20,1 | 349,49 |
| WebGL2 | 11565 | 164 | 70,1 | 30,1 | 347,27 |

Ümumi 26 ölçmədə ən aşağı orta sürət 59,35 FPS, ən yüksək 95-ci persentil 24,9 ms oldu. P95 kadr intervallarının 95 faizinin aşmadığı vaxtdır. Ən uzun interval 70 ms idi. Ayrı-ayrı kadrlarda qısa ləngimələr mümkündür.

**Tövsiyə.** İlkin High profilini saxla. WebGL 2-də Megacook yük sınağı 59,35 FPS verdi. High profilində körpüdən uçanda, həmçinin Ultra və Megacook profillərində p95 üçün 16,67 ms hədəfi də bəzi səhnələrdə aşıldı.

WebGPU ölçmələrinin bir hissəsi yerli videonun oxudulması ilə eyni vaxta düşdü. Başlanğıca modul yüklənməsi, səhnənin qurulması və qrafik proqramların hazırlanması daxildir. İlk 30 intervala profil dəyişməsi və əlavə obyektlərin yaradılması təsir edə bilər. Yaddaş göstəricisi yalnız Three.js-in izlədiyi resursları əhatə edir. Brauzerin `requestAnimationFrame` intervalları ekran rejimindən və fon yükündən asılıdır. Bu qısa ölçmələr bir kompüterə aiddir. Başqa cihazlarda kadr sürəti dəyişə bilər.

## Təkrar sınaq

```sh
npm run benchmark -- --seconds=2
npm run benchmark -- --seconds=2 --webgl
npm run benchmark:flight -- --quality=2
npm run benchmark:flight -- --quality=2 --webgl
```

`--json` bütün nəticələri çıxarır. `--strict` orta sürətin 60 FPS-ə çatmasını və p95-in 16,67 ms həddini aşmamasını tələb edir. Sabit səhnə sınağı hər kadrda çəkim çağırışlarının sayını 1 500-dən aşağı gözləyir.

[Yük sınağı](../tools/benchmark.mjs) · [Uçuş sınağı](../tools/flight-profile.mjs) · [V2 qeydləri](v2.md) · [Oyunu açmaq](../README.md)
