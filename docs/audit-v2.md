# V2 xəritə və keçid auditi

**56 sınağın hamısı keçdi.** [15 əlavə sınaq](../tests/audit-v2.test.ts) oyunun qurduğu relyef, tikililər, hərəkət və toqquşma hesabı ilə işləyir. Layihə qovluğunda bu əmrlə nəticəni mövcud coğrafiya və uçuş sınaqları ilə birlikdə yoxlamaq olar.

```powershell
node --import tsx --test --test-concurrency=2 tests/topology.test.ts tests/geography.test.ts tests/flight.test.ts tests/cistern.test.ts tests/interiors.test.ts tests/landmarks.test.ts tests/outcrops.test.ts tests/audit-v2.test.ts
```

## Ölçmələr

| Sahə | Yoxlama və nəticə |
| --- | --- |
| Sahil | Relyefin 410 881 düyünündə üçbucaqların ortaq kənarları üzrə quru və su sahələri ayrıldı. Şah dili materiklə birləşir. Pirallahı ayrıdır. Masazır, Böyükşor və körpü hövzəsinin Xəzərə çıxışı yoxdur. |
| Miqyas | Daxili sular kontura daxil ediləndə oyunla [oflayn sahil cədvəlinin](geography.md) quru sahələri 138 443 ortaq düyündə üst-üstə düşür. Birləşmə 140 153 düyündür. Örtüşmə 98,78%, ən böyük yerli fərq 50 oyun metridir. Natural Earth xəttinin dəyişdirilməmiş 13 nəzarət nöqtəsi də yoxlanır. |
| Relyef və əşyalar | 819 200 səth üçbucağının hər biri öz yarımxanasını örtür. 3 453 qayanın, 4 780 ot topasının, 2 500 duz layının və 4 palçıq gölməçəsinin hər birində azı bir təpə nöqtəsi yerə çatır. Altı kənddə 167 obyektin altlığı, o cümlədən 131 zeytun ağacının yeri yoxlandı. |
| Daş yollar və bağlar | Bütün 29 780 döşəmə üçbucağının mərkəzi ilə torpaq arasındakı fərq 29 ± 1 mm-dir. Səkkiz yolun 2 804 nöqtəsində qayalar yolu kəsmir. 88 sərv gövdəsi və 2 026 ot topası torpağa oturur. Hər kənddəki beş evin girişindən keçmək olur. |
| Uçuş | Körpünün beş tağında üç detal səviyyəsi üzrə 30 × 20 m boş keçid var. Orta tağdan 20 m hündürlükdə düz uçuşda hər əjdahanın beş vəziyyəti ölçüldü. Modelin tutduğu ümumi en Glacies üçün 26,73 m, Ignis üçün 26,82 m oldu. |
| Girişlər və xəritə | 30 evdə və karvansarada piyada giriş-çıxış, 6 ovdanda eniş, kameranın geri çəkilməsi və dağıntı zamanı torpaq örtüyünün bağlanması sınaqdan keçdi. Atəşgahda 8 kamera yolu daş üçbucaqları ilə tutuşduruldu. 21 məntəqə üzrə sürətli keçiddən sonra hər iki baxış rejimində xəritə kamerası 6 000 metrə qalxdı. |
| Xəzər | 7 gəminin hər biri üçün 190 saniyə ərzində hər 0,25 saniyədən bir gövdə ilə dönən 15 nöqtə ölçüldü. Gəmi altı ilə dəniz dibi arasında qeydə alınan ən kiçik məsafə 4,23 m oldu. |

## Aşkarlanıb düzəldilən hallar

- Yamaclarda mərkəzinə görə siyahıdan çıxarılan daşlar bəzi yerlərdə 2,25 m-ə qədər toqquşma fərqi yaradırdı. Bütün daşlar hesaba alındı. Səthdən 25 sm-dən çox yuxarıda qalan, yuxarı yönəlmiş 42 431 üçbucaq mərkəzində əvvəllər 384 uyğunsuzluq vardı. Yolların açılmasından sonra qalan 42 384 üçbucaq mərkəzinin təkrar sınağında uyğunsuzluq qalmadı.
- Dörd qala həyətində külək arxadan əsəndə əjdaha bir kadrda nazik divarı keçə bilirdi. Hərəkət ən çoxu 1,08 metrlik üfüqi addımlara bölündü. Divarlar 20, 30, 60 və 144 Hz sınaqlarında uçuşu saxladı.
- Piyada süvari daş neft quyusundan keçə bilirdi. Hər iki yataqdakı 10 quyuda daş kənar indi yolu kəsir. Quyu dağılanda keçid açılır. Qalan 30 çəlləyin və 40 hasar dirəyinin yeri model üzərində yoxlandı.
- Atəşgahın künclərində xəritə kamerası dama sıçrayırdı. İndi kamera tağa çatmazdan əvvəl keçidin ortasına və düzgün hündürlüyə gəlir. Daş haşiyənin tutduğu yer də nəzərə alınır.
- Mağaranın kənarlarında eniş səthi daşdan aralı düşürdü. Eniş hündürlüyü indi qaya modelindən alınır. Test damın 9 nöqtəsini və alt keçiddəki daş kürsünün 4 səviyyəsini ayrıca yoxlayır.
- Nardaran və Mərdəkanın dairəvi qüllələrində uzaqdan baxanda məşəlin dayağı itirdi. İndi hər iki qüllədə alovun başlanğıc nöqtəsi üç detal səviyyəsində də dayağın üstünə düşür.

Sahil ölçüsü oyunun öz [xəritə məlumatına](geography.md) aiddir. Üfüqi məsafələr təxminən 20 dəfə qısaldılıb. Yoxlamalar prosessorda model həndəsəsini, materialın dəyişməsini və seçilmiş marşrutları əhatə edir. Ekrandakı hər piksel, bütün mümkün uçuş bucaqları və hər xırda bəzək ayrıca yoxlanmayıb.
