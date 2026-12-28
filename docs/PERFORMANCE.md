# Performans ölçmələri

**Sınaq mühiti.** Windows, Chrome 159, NVIDIA GeForce RTX 5060 Ti, Core i5-14400F, 32 GiB sistem yaddaşı. Playwright Chrome-u görünməz rejimdə işlədir. Pəncərə 1440 × 900 CSS piksel, cihazın piksel nisbəti 1-dir. Hər profilin daxili render ölçüsü aşağıda verilib.

**Metod.** İlkin yükləmə və profil keçidi bitəndən sonra hər səhnə üçün üç saniyə ərzində `requestAnimationFrame` çağırışları arasındakı vaxt ölçülüb. Birinci səhnədə əjdaha Balaxanı üzərində havada dayanır. İkinci səhnəyə 28 neft quyusu, səkkiz yanan zəfəran sahəsi, səkkiz donmuş buğda sahəsi, donmuş qalalar və təkrar partlayışlar əlavə olunub. Hər iki rejim eyni kamera ilə ayrıca yoxlanılıb.

| Profil | Daxili ölçü | WebGPU adi FPS | WebGPU yükdə FPS | WebGL 2 adi FPS | WebGL 2 yükdə FPS | Ən çox çəkim çağırışı |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Low | 993 × 621 | 199,68 | 200,01 | 199,35 | 200,01 | 135 |
| Medium | 1224 × 765 | 196,34 | 182,00 | 199,34 | 200,01 | 170 |
| High | 1440 × 900 | 198,34 | 182,67 | 200,01 | 197,01 | 182 |
| Ultra | 1800 × 1125 | 200,01 | 159,00 | 200,01 | 200,01 | 198 |
| Megacook | 2160 × 1350 | 199,67 | 164,07 | 200,01 | 196,01 | 212 |

| Ağır səhnə | Ən yüksək 95-ci persentil | Ən uzun kadr | Three.js-in izlədiyi pik yaddaş |
| --- | ---: | ---: | ---: |
| WebGPU | 10,0 ms | 54,9 ms | 238,52 MiB |
| WebGL 2 | 5,1 ms | 30,0 ms | 236,65 MiB |

Bütün nümunələrdə orta sürət 60 FPS-dən yuxarı olub. Ölçülən kadrların ən azı 95%-i 16,67 ms həddini keçməyib. Ən uzun kadr hər iki rejimdə Megacook profilinə düşüb. Bu, qısa ləngimələrin qaldığını göstərir.

**Məhdudiyyətlər.** Ölçülər Vite-ın inkişaf versiyasında, bir kompüterdə və qısa intervallarda alınıb. Brauzerin kadr planlaşdırması, ekran tezliyi və fon prosesləri nəticəyə təsir edə bilər. Kalibrlənmiş GPU vaxtı, başqa cihazlar, uzunmüddətli sabitlik və bütün xəritə üzrə ən ağır kadrlar ayrıca yoxlanmalıdır. Three.js özünün izlədiyi resursları göstərir. Tam VRAM istifadəsi və alternativ atlasla müqayisəli qənaət ölçülməyib.

## Təkrar icra

```sh
npm run benchmark -- --seconds=3
npm run benchmark -- --seconds=3 --webgl
```

`--json` detallı ölçmələri maşınla oxunan formada verir. `--strict` rejimi orta sürət 60 FPS-dən aşağı, 95-ci persentil 16,67 ms-dən yuxarı və ya çəkim çağırışlarının sayı 1500-ə bərabər və ya çox olanda uğursuzluq kodu qaytarır. Ayrı-ayrı ləng kadrların qiymətləndirilməsi üçün `maxMs` göstəricisinə də bax.

[Ölçmə skripti](../tools/benchmark.mjs) · [GDD üzrə icra qeydləri](GDD.md) · [Oyunu açmaq](../README.md)
