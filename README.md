# Ignis & Glacies

**Medieval Absheron Dragon Realms** · MedivialDragon · v0.2.0

Orta əsr Abşeronunda təkoyunçulu 3D əjdaha macərası. Ignis ilə Balaxanı quyularını alovlandır, Glacies ilə Xəzərin səthini dondur, sonra iki gücü birləşdir. «Xəzrinin sınaqları» yeddi tapşırıqdan ibarətdir. Son sınaqdan sonra dünyanı sərbəst gəzə bilərsən.

![Əjdaha seçimi, macəra və Xəzər yarışı](docs/menu.jpg)

V2-də Bakı buxtasından Şah dilinə qədər uçmaq, daş evləri gəzmək, ovdan suyundan içmək və Xəzər üzərində daha üç əjdaha ilə yarışmaq olar. [Oyun yenilikləri](docs/v2.md) · [İki videonun təhlili](docs/references-v2.md) · [Xəritə mənbələri](docs/geography.md)

## Oyunu aç

Hazır yığım bu qovluqdadırsa, **`dist/Ignis-Glacies.html`** faylını Chrome və ya Edge ilə aç. Musiqi, menyu təsvirləri, şriftlər və oyun kodu həmin fayla daxildir. İnternet və ayrıca server tələb olunmur. Klaviatura və siçanla oynamaq tövsiyə edilir.

Mənbə kodundan başlamaq üçün Node.js 22.12+ və npm ilə layihənin kök qovluğunda bu əmrləri işə sal.

```sh
npm ci
npm run dev
```

Terminalda göstərilən yerli ünvanı aç. Windows PowerShell `npm.ps1` faylını bloklayarsa, `npm` əvəzinə `npm.cmd` istifadə et. Qrafik sürətləndirmə aktiv olmalıdır. WebGPU olmayan uyğun cihazlarda oyun WebGL 2-yə keçir. Yerli serverdə `/?webgl` ünvanı ilə həmin rejimi ayrıca seçmək olar.

- `npm run build` tip yoxlamasını aparır, server üçün `dist/index.html` və onun resurslarını, həmçinin təkfayllı oflayn versiyanı yaradır.
- `npm run preview` server üçün yığımı yerli ünvanda açır. `index.html` faylı HTTP serverindən işləyir.
- `npm run portable` yalnız təkfayllı versiyanı və lisenziya bildirişlərini yeniləyir.

## İlk uçuş

![Ignis Balaxanı üzərində](docs/flight.jpg)

Baş menyuda **Ignis** seç və **Oyuna başla** düyməsini bas. Başlanğıcda nişangah neft quyusunun üstündədir. Siçanı tərpətmədən **R** düyməsini bir saniyə saxla. Quyular alışanda **R** düyməsini burax, **Q** ilə Glacies-ə keç və eyni nöqtəyə yenə **R** ilə buz püskürt. Qaynar şüşənin parçalanması ikinci tapşırığı tamamlayır.

**M** ilə xəritəni aç, **Ramana** işarəsini, sonra **Sürətli uçuş** düyməsini seç. Bürcə yaxınlaşanda **E** bas. Qonandan sonra **X** ilə daş dişləri qır. Sonrakı hədəf ekranın yuxarı sağ küncündə göstərilir.

| Düymə | Hərəkət |
| --- | --- |
| W / S, A / D | İrəli və geri hərəkət, sola və sağa dönüş |
| Space / C | Yüksəlmək və enmək |
| Shift | Sürətlənmək. Xəzri arxadan əsəndə enerji sərf olunmur |
| Siçan | Nişan almaq. Orta düyməni saxlayıb sürüşdürməklə uçuşu yönəltmək |
| Sağ klik və ya R | Əjdahanın nəfəsini idarə etmək |
| Sol klik | Əjdaha rejimində nəfəs, süvari və piyada rejimlərində arbalet |
| Z | Süvari və ya piyada kimi arbaletdən atəş açmaq |
| Q / V | Ignis ilə Glacies arasında keçid / əjdaha və süvari baxışları arasında keçid |
| E / F | Qonmaq və ya qalxmaq / süvari kimi yerə enmək və ya yenidən minmək |
| X | Yaxından zərbə. Qüllədə sipəri, darvazada qapını, donmuş tikilidə divarları sındırır |
| M | 6000 metrlik canlı xəritə. Yerə kliklə öz nişanını qoy və ya məntəqədən sürətli uçuş seç |
| Xəritədə siçan və oxlar | Təkərlə və ya + / − ilə yaxınlaşdır, sürüklə və ya oxlarla hərəkət et. 0 başlanğıc görünüşə qaytarır, H işarələri gizlədir |
| T | Xəzər yarışına başla və ya macəraya geri qayıt. Finişdə Enter təkrar yarış açır |
| B | Qayalıq yuvanın yaxınlığında kristal xərcləyib gücləri və zirehi artırmaq |
| N | Gecə və gündüz arasında keçid |
| P | Vaxtı dayandırıb foto rejiminə keçmək. Siçanı sürüşdür, WASD və Space/C ilə hərəkət et, təkərlə baxış bucağını dəyiş, Enter ilə PNG saxla |
| Esc | Fasilə, xəritədən və ya alt menyudan çıxış |

## Xəzər yarışı

![Xəzərdə dörd əjdahanın yarışı](docs/race.jpg)

Əsas menyuda **Xəzər yarışı** seç və ya uçuşda **T** bas. Geri sayım bitəndə **Shift** saxla, **A** və **D** ilə döngələri al. Şah dili tərəfdən Bakı buxtasına gedən 2 626 metrlik yolda 13 cüt bayrağın arasından ardıcıllıqla keç. Keçid sayılması üçün hündürlük 53 metri aşmamalıdır. Şamandıraları ötürmüsənsə, işarəyə qayıt. Finişdə **Enter** yenidən yarışdırır, **T** macəraya qaytarır. Şəxsi rekord ayrıca saxlanır.

## Kəşf et

- **M → Qala kəndi → Sürətli uçuş**. Nişangahı evin üstündə saxlayıb **R** bas. Divarın qaralmasını, tirlərin közərməsini, damın çökməsini və külün sovrulmasını izlə. Tikilini çökməmiş xilas etmək üçün **Q** ilə Glacies-ə keç və buz püskürt.
- **M → Qala kəndi → Ovdana get**. **W** ilə 22 pilləni en, suya yaxınlaşaraq canını və gücünü bərpa et. **S** ilə yuxarı qalx və həyətdə **F** bas.
- Eyni menyuda **Daş ev**, yaxud **M → Karvansara → İç həyət** seç. Qapıdan içəri **W** ilə keç. **A** və **D** ilə dön.
- **M → Xəzər dənizi**. Glacies suyun üzərində müvəqqəti buz yaradır. Süvari buzun üstünə enə bilər. Ignis buzu əridəndə yaranan buxar yaxınlıqdakı oyunçunu müdafiəçilərdən gizlədir.

## Yaddaş

Tapşırıqlar, kristallar, gücləndirmələr və ayarlar brauzerin yerli yaddaşında saxlanır. Fasilə verəndə və ya səhifədən çıxanda mövqe, günün vaxtı, yol nişanı və dağıdılmış tikililər də yazılır. Yeni sessiyada canlıların vəziyyəti, can və enerji yenilənir. Mərmilər, müvəqqəti buz, alov və buxar saxlanmır. Server ünvanı, oflayn fayl və ayrı brauzer profillərinin yaddaşları fərqlənə bilər. **Yeni oyun** əmri yalnız təsdiqdən sonra həmin profildə irəliləyişi sıfırlayır.

## Yoxlamalar

| Əmr | Əhatə |
| --- | --- |
| `npm test` | Relyef, toqquşma, marşrut, uçuş, döyüş, saxlama, dillər, əjdaha skeleti, cilov və səs |
| `npm run test:menu` | 7 dildə 8 ekran ölçüsü, idarəetmə və ayarlar |
| `npm run test:browser` | Chrome-da real klaviatura və siçan əmrləri ilə bütün tapşırıqlar, foto, saxlama və sıfırlama |
| `npm run test:browser -- --webgl` | Eyni oyun ssenarisinin WebGL 2-də icrası |
| `npm run test:v2` | Canlı xəritə, yanma, söndürmə, ovdan, ev, karvansara və yaddaş. WebGL 2 üçün `-- --webgl` əlavə et |
| `npm run test:race` | 13 keçid, finiş, rekord, menyudan başlama və macəraya qayıtma |
| `npm run test:touch` | Chrome-da beş telefon və planşet ölçüsündə toxunma hadisələri |
| `npm run test:portable` | Əvvəlcədən yığılmış faylın şəbəkəsiz işə salınması və uçuş sınağı |
| `npm run verify` | Format, sınaqlar, yığım və brauzer ssenarilərinin ardıcıl icrası |
| `npm run benchmark -- --seconds=3` | Beş qrafika profilində adi və yüksək yük ölçmələri. WebGL 2 üçün `--webgl` əlavə et |
| `npm run benchmark:flight` | Daş körpünün altından uçuş, alov və yarışda kadr vaxtı. WebGL 2 üçün `-- --webgl` əlavə et |
| `npm run architecture` | 15 memarlıq modelinin hər birini beş rakursdan göstərən üç vərəq |
| `npm run combustion` | Evin və karvansaranın yanmasını mərhələlərlə göstərən iki vərəq |

Brauzer sınaqları və memarlıq vərəqləri üçün yerli Chrome lazımdır. Edge üçün PowerShell-də `$env:CHROME_CHANNEL = 'msedge'` seçilə bilər. Testlər ayrıca brauzer profillərində işləyir. Git-ə daxil edilməyən yerli nəticələr `tmp/` qovluğuna yazılır.

[İcra qeydləri və GDD ilə uyğunluq](docs/GDD.md) · [Memarlıq 1–5](docs/architecture-1.webp) · [Memarlıq 6–10](docs/architecture-2.webp) · [Memarlıq 11–15](docs/architecture-3.webp) · [Xəritə auditi](docs/audit-v2.md) · [Kadr sürəti](docs/PERFORMANCE.md)
