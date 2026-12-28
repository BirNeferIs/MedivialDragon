# GDD üzrə icra qeydləri

**Ignis & Glacies · 0.2.0** Azərbaycanca başlayan, brauzerdə işləyən təkoyunçulu 3D RPG prototipidir. [V2 yeniliklərində](v2.md) yeni mətn planı və iki video üzrə görülən işlər, aşağıdakı cədvəldə ilkin PDF-dəki istiqamətlər verilir.

Mənbə «Medieval Dragon RPG — Yekun Master GDD, Abşeron Dünyası, Vizual Referanslar və 10-Agent Mega-Prompt» sənədinin 19 səhifəsidir. Səhifə nömrələri PDF faylındakı fiziki sıraya əsaslanır. 5, 7 və 11-ci səhifələrdə referans təsvirləri görünmədiyi üçün həmin səhnələrə aid başlıqlar, mətn və qonşu səhifələrdəki nümunələr əsas götürülüb. İstifadəçinin PDF faylı repoya əlavə edilməyib.

Sənəddəki mühərrik seçimlərindən **Three.js r188** istifadə edilir. WebGPU əsas render yoludur. WebGL 2 ehtiyat rejimidir. Vasitələr TypeScript, Vite, Playwright və Node test moduludur.

## Oyun dövrü

Yeddi sınaq ilkin versiya üçün əlavə edilib. Hər sınaq ilk dəfə tamamlananda üç kristal verir. Gəmi, araba və mancanaqlar da qənimət mənbəyidir. Oyunçu məqsədləri başqa ardıcıllıqla yerinə yetirə bilər. Növbəti ipucu ilk yarımçıq tapşırığı göstərir.

| Məkan | Oyunçunun hərəkəti | Dünyada nəticə |
| --- | --- | --- |
| Balaxanı | Ignis ilə quyunu alovlandır | Od yaxınlıqdakı quyulara yayılır |
| Qumluq | Eyni nöqtəyə od, sonra buz püskürt | Obsidian parçalanır, termal şok yaxınlıqdakı hədəfləri vurur |
| Ramana | 72 m daxilində E ilə qon, X ilə vur | Bürcün daş dişləri qırılır |
| Xəzər | Glacies ilə gəmini dondur | Gəmi hərəkəti və atəşi dayandırır |
| Buz səthi | Alovla buzu ərit | Buxar yaxın məsafədə düşmənin nişan almasına mane olur |
| Şah sarayı | Darvazaya yaxınlaşıb X ilə vur | Qapı açılır və keçiddən uçmaq olur |
| Qayalıq yuva | B ilə gücləndirmə seç | Mavi plazma, kristal şaxta və süvari zirehi iki səviyyəyə qədər yüksəlir |

![6000 metr yüksəklikdə canlı xəritə, məntəqələr və sınaqlar](map.jpg)

## On iş istiqaməti

| Rol | Həyata keçirilən hissə | Əsas fayllar |
| --- | --- | --- |
| Agent 0 · inteqrasiya | Oyun rejimləri, tapşırıqlar, kristallar, mövqenin və tikililərin saxlanması | [game](../src/game.ts), [journey](../src/journey.ts), [checkpoint](../src/checkpoint.ts) |
| Agent 1 · əjdaha və süvari | 120 sümüklü skelet, animasiyalı qanad, caynaq, quyruq, buynuz və buz tikanları, zirehli süvari, yəhər, iki hörülmüş Verlet cilovu | [dragon](../src/dragon/) |
| Agent 2 · dünya və memarlıq | 4 × 4 km relyef, Xəzər, Yanardağ, 6 kənd, Şirvanşahlar sarayı, İçərişəhər, 4 qala, 5 tağ, 3 bayraq motivi, 13 tikili növü | [land](../src/land.ts), [realm](../src/realm.ts), [architecture](../src/architecture/) |
| Agent 3 · elementlər | Alov, buz, şüşə, kül, buxar, qırıntılar, daş divarların mərmilərə sipər olması, dağıntılar | [combat](../src/combat.ts), [effects](../src/effects/) |
| Agent 4 · canlı dünya | Qağayılar, kəndlilər, yük dəvələri, at arabaları, nafta mancanaqları, gəmilər, kəndlərdə A* və bina uçanda yenilənən keçidlər | [life](../src/life/), [navigation](../src/life/navigation.ts) |
| Agent 5 · səs | 24 sintez edilmiş effekt, külək, dalğa, qanad və cilov səsləri, HRTF, əks-səda və orijinal musiqi. Beş səviyyə tənzimləyicisi və binaural seçim | [sound](../src/sound/), [musiqi](../public/khazri.mp3) |
| Agent 6 · interfeys | AZ, TR, EN, RU, JA, ZH, KO, 21 məntəqəli canlı xəritə, hərəkətli karvan və gəmi işarələri, yol nişanı, foto rejimi | [hud](../src/hud.ts), [words](../src/words.ts), [locales](../src/locales/) |
| Agent 7 · yükləmə | İrəliləyiş ekranı, bina detalları, effektlər və hər iki əjdaha görünüşü üçün əvvəlcədən kompilyasiya | [warmup](../src/warmup.ts), [main](../src/main.ts) |
| Agent 8 · topologiya | 819 200 yer üçbucağının yoxlanması, beş tağdan uçuş, qüllələrə qonma, darvaza, mağara və xəritə kamerası | [flight.test](../tests/flight.test.ts), [topology.test](../tests/topology.test.ts) |
| Agent 9 · performans | Üç detallılıq səviyyəsi, 4096² ümumi atlas, instanslaşdırma, WebGPU-da klasterli işıqlar, beş profilin ölçülməsi | [atlas](../src/architecture/atlas.ts), [benchmark](../tools/benchmark.mjs) |

### Memarlıq vərəqləri

Hər sətir bir tikilinin oyun modelini ön, arxa, sol, sağ və yuxarıdan göstərir. [Birinci vərəqdə](architecture-1.webp) saray, iki bürc, ev və karvansara, [ikinci vərəqdə](architecture-2.webp) ovdan, dəmirçi emalatxanası, bazar, viaduk və dəyirman yer alır. [Üçüncü vərəqdə](architecture-3.webp) İçərişəhər, Qız qalası, Atəşgah, Ramana və Nardaran qalaları var. `npm run architecture` səhnədəki modellərdən üç 3600 × 2400 WebP faylı yaradır.

### Görüntü

[Əhəngdaşı və qum](../src/stone.ts), [su və sahil](../src/terrain.ts), [həcmli buludlar](../src/clouds.ts), [səma və qum fırtınası](../src/sky.ts) eyni koordinat sistemindən istifadə edir. Müsbət X şərq, mənfi Z şimaldır. Y dəniz səviyyəsindən hündürlüyü metrlə göstərir. Xəritə kamerası körpü və mağara kimi qapalı yerlərdən çıxır, təxminən 1800 m hündürlükdə bulud qatından keçir və 6000 m-də dayanır.

Bütün profillərdə ACES işləyir. High və yuxarıda HDR parıltısı, hərəkət və istilik effektləri, gündüz, qürub, gecə və buz üçün [dörd rəng palitrası](../src/grading.ts) aktivdir. Low kölgələri və xırda relyef detallarını söndürür.

## Ölçmələr və sərhədlər

[Performans qeydlərində](PERFORMANCE.md) sınaq səhnəsi, orta sürət, gecikmələr və ölçmələrin məhdudiyyətləri verilib. [Başlama qaydası və bütün əmrlər](../README.md) əsas sənəddədir.

- İndiki versiyada döyüş, uçuş, yeddi sınaq, Xəzər yarışı və sərbəst gəzinti var. Tam süjet kampaniyası, dialoqlar, peşəkar səsləndirmə və istehsal səviyyəsində fərdi heykəltəraşlıq modelləri sonrakı mərhələlərə qalır.
- Məkanlar oynanış üçün sıxlaşdırılıb. Abşeronun coğrafiyası, tarixi bayraqlar və memarlıq bədii şərhdir. Altı ovdana, kənd evlərinin əsas otaqlarına və karvansaranın həyətinə piyada girmək mümkündür. Tikililərin bir hissəsi yalnız çöldən görünür.
- Uçuş və dağıntılar sadələşdirilmiş fizika ilə işləyir. Divarlar və böyük tikililər üçün analitik toqquşma sərhədləri var. Xırda bəzəklər və hər qanad ucu üçün ayrıca toqquşma hesablanmır.
- WebGPU klasterli irəli renderdən istifadə edir. WebGL 2-də aktiv nöqtə işıqlarının sayı daha azdır. Cihazlar üzrə sabit 60 FPS, sıfır gecikmə və 75% VRAM qənaəti təsdiqlənməyib.
- Saxlama brauzerin yerli yaddaşından asılıdır. İlkin hədəf klaviatura və siçanlı kompüterdir. Toxunma düymələri mövcuddur, real telefonlarda tam sınaq aparılmayıb.
