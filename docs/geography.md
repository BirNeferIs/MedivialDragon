# Abşeron xəritəsi necə quruldu

Xəritədə yuxarı şimaldır. Abşeron qərbdə materikə birləşir, Xəzər şimalı və cənubu əhatə edir. Pirallahı adası şərqdə, Şah dili isə cənub-şərqdədir. Yarımadanın bütöv formasını və Bakı buxtasının mövqeyini [ESA-nın Sentinel-2 təsviri](https://www.esa.int/ro/media/earth-from-space-baku-azerbaijan) ilə, Şah dilinin yerini [Ekologiya və Təbii Sərvətlər Nazirliyinin məlumatı](https://www.eco.gov.az/az/melumat-merkezi/tebii-servetlerimiz/milli-parklar/abseron-milli-parki/elaqe) ilə tutuşdurmaq olar.

## Məlumatlar və miqyas

Xəritənin mərkəzi təxminən 49,962° şərq uzunluğu, 40,424° şimal enliyidir. Bir uzunluq dərəcəsi 4235, bir enlik dərəcəsi 5550 oyun metrinə düşür. Üfüqi məsafələr təxminən 20 dəfə qısaldılıb. Oyun daxilindəki 4 × 4 km sahəyə gerçəkdə təxminən 80 × 80 km ərazi uyğun gəlir.

- Sahil xəttinin və Pirallahı adasının əsası [Natural Earth 1:10 milyon vektorudur](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-coastline/). Bakı buxtasının daxili qövsü və Şah dilinin ensiz qum zolağı bu miqyasda ayrıca işlənib.
- Yüksəkliklər [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) arxivindəki iki [Skadi](https://github.com/tilezen/joerd/blob/master/docs/formats.md#skadi) cədvəlindən götürülüb. Hündürlüyə 28 m düzəliş edilir və xırda sıçrayışlar süzülür. Sahildən məsafə və yüksəklik üçün cədvəl 481 × 321 nöqtədən ibarətdir. Bunun 321 × 321 nöqtəsi uçuş sahəsinə, qərbdəki əlavə 160 sütun dağ mənzərəsinə aiddir. Cədvəl oflayn yığıma daxildir. [Məlumat müəllifləri](../public/MAP-CREDITS.txt)
- 641 × 641 nöqtə üzərində oyun relyefi qurulur. Uçuş, kamera və görünən 819 200 üçbucaq eyni diaqonal üzrə səthi hesablayır. Su üzərində dalğaların altındakı istinad müstəvisi 0 metrdir. Qərb sərhədindən o yana görünən dağlar yalnız fon üçündür.
- Şaquli miqyas, yaşayış yerləri, qala həyətləri, körpünün su kanalı, duz gölləri, palçıq kraterləri, yarğanlar və küləyin yaratdığı barxanlar oyun üçün işlənib. İki gölün forması və rəngi bədii seçimdir. İstiqamətləndirmə və tarixi ölçü üçün müasir topoqrafik xəritədən istifadə etmək lazımdır.

## Tarixi istiqamətlər

[İçərişəhər, Şirvanşahlar sarayı və Qız qalası](https://whc.unesco.org/en/list/958) buxtanın qərb sahilində yanaşı yerləşdirilib. Saray təpədə, [Qız qalası](https://icherisheher.gov.az/en/monuments/show/qiz-qalasi) aşağı sahil terrasındadır. [Qala divarlarının](https://icherisheher.gov.az/monuments/show/qala-divarlari) müxtəlif dövrlərə aid detallarından və [Suraxanı Atəşgahından](https://surakhani-ih.gov.az/az/medeniyyet.html) istifadə edilib. [Yanardağda təbii alovlar](https://azerbaijan.travel/in-the-abode-of-flames-an-exciting-adventure) ayrı zolaq yaradır. Qalaların ölçüləri, açılan keçidlər, eyni dünyada görünən müxtəlif dövr bayraqları və tikililər fantastik süjetə uyğunlaşdırılıb.

## Oflayn coğrafi cədvəli yenidən yaratmaq

Adi oyun və yığım üçün bu addımlar lazım deyil. Mənbə məlumatını yeniləyəndə aşağıdakı üç arxivi göstərilən adla `tmp/` qovluğuna saxla və layihənin kökündə Python 3 ilə `python tools/relief.py` çalışdır. Skript şəbəkəyə çıxmır və əlavə paket istəmir.

| Yerli ad | Mənbə |
| --- | --- |
| `ne-coast.zip` | [Natural Earth · ne_10m_coastline.zip](https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_coastline.zip) |
| `N40E049.hgt.gz` | [Skadi · 49°E](https://s3.amazonaws.com/elevation-tiles-prod/skadi/N40/N40E049.hgt.gz) |
| `N40E050.hgt.gz` | [Skadi · 50°E](https://s3.amazonaws.com/elevation-tiles-prod/skadi/N40/N40E050.hgt.gz) |

Sahil mənbəsinin nöqtə sayı dəyişsə, skript dayanır. Bu halda Şah dili və Bakı körfəzi üçün əl ilə verilmiş koordinatların qoşulduğu yerləri təkrar yoxlamaq lazımdır.
