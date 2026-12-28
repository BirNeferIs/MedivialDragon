# İki videonun ayrı təhlili · Ignis & Glacies V2

Videoların veb pleyerdə göstərdiyi müxtəlif vaxtlardakı kadrları müqayisə etdim. Vaxtlar saniyə ilə, təxminidir. Hər bir kadrı ayrıca dekodlaşdırmaq və səsi başdan sona yoxlamaq mümkün olmadı. Texnika adları ekrandakı yazılardan və TikTok müəllifinin təsvirindən gəlir. Görüntü müəllifin hansı alqoritmi işlətdiyini sübut etmir. Son sütun bizim səhnə üçün seçimdir. Tətbiq və yoxlama nəticələri [V2 qeydlərində](v2.md) verilir.

## 1 · [Instagram · cizirt](https://www.instagram.com/reel/DhdNeCmgVjq/)

46,74 saniyəlik şaquli çarxda uzunboyunlu su əjdahası şamandıraların arasından keçir. 2,1 saniyədə qırmızı geyimli fiqur və gövdə sadə həndəsi hissələrdən ibarətdir. Sonra şaquli işıqlı xətt eyni səhnənin iki görünüşünü ayırır. 42-ci saniyədə alçaq günəş arxadan düşür, qayanın konturu, parlaq su yolu və tünd əjdaha silueti eyni anda seçilir.

| İşarə · vaxt | Görünən xüsusiyyət | Abşeron səhnəsinə tətbiq prinsipi |
| --- | --- | --- |
| I01 · 8,8 | Displacement, su müstəvisinin dalğalanması | Xəzərin siluetini uzun dalğa ilə hərəkətə gətirmək, dayazlığa uyğun azaltmaq |
| I02 · 10,1 | Blender başlığı, buynuz, ağız, diş, detallı boyun və yəhər | Çənə, pulcuq və tacı müxtəlif tərəflərdən oxunan orijinal model, uzaqda aydın siluet |
| I03 · 12,7 | Instancing, bayraq sıraları, qayalar, qağayılar və rəqiblər | Sahili təkrarlanan, ölçüsü və istiqaməti dəyişən daş, quş, bayraq və qayıqlarla canlandırmaq |
| I04 · 16,4 | Normal map, xırda su qırışları və pulcuq relyefi | İri dalğadan asılı olmayan iki istiqamətli xırda qırış, pulcuqda çəp işıq |
| I05 · 18–20 | PBR, şüşəvari su, mat naxışlı yəhər və parlaq pulcuqlar | Parça, metal, dəri və daş üçün ayrı səth reaksiyaları |
| I06 · 21–22,5 | Shadow map, obyekt və gövdənin istiqamətli kölgəsi | Eyni günəş istiqamətindən gələn hərəkətli kölgə, aşağı uçuşda yerə bağlanma |
| I07 · 23,9–24,7 | Ambient occlusion, künc və yarıqların tündləşməsi | Daş araları, yəhər altı və ayaq dibində təmas kölgəsi |
| I08 · 26,7–29 | HDRI, buludlar və su üzərində isti işıq zolağı | Göy, günəş, üfüq, material əksləri və su üçün ortaq işıq rejimi |
| I09 · 31,9 | Atmospheric scattering, uzanan perspektivdə dağların solması | Uzaq sahili ilıq dumanın içində qatlara ayırmaq, yaxın nişangahı aydın saxlamaq |
| I10 · 32–34,2 | 10-cu başlıq dəqiq oxunmadı. Gövdənin yanlarında ağ köpük və sıçrantı seçilir | Suya yaxın hərəkətə bağlı ikiqat iz və damcıları sınamaq |
| I11 · 34,2–36,2 | Bloom, fənərlər və günəş ətrafında yumşaq işıq | Şüalanmanı yalnız parlaq sahələrdə artırmaq, HUD-u qorumalı |
| I12 · 38,4–42 | Color grading, bal rəngli günbatımı və sərin kölgə | Gün, gecə, şaxta və axşam üçün rəng tarazlığı |
| I13 · 12,7–38,4 | Baş müxtəlif tərəflərə dönür, boyun S formasında əyilir, çənə açılır. Süvari ayaqlarını aralayır, qollarla iki cilovu dartır, plaş geriyə yatır | Başdan başlayan gecikmiş dalğa, iki müstəqil kəndir, əks istiqamətə ağırlıq və küləkdə parça |
| I14 · 2,1–42 | Arxadan izləyən kamera, aşağıda yer və sürət, 3-cü yerdən 1-ci yerə keçid və təxminən 28–47 km/saat | Süvari rejimində çiyin və boyun üzərindən baxış. Uçuşda sürət və marşrut, Xəzər yarışında yer, vaxt və keçid sayı |

## 2 · [TikTok · Mert AI Lab](https://www.tiktok.com/@mertailab/video/7724153775480474888)

[TXT-dəki qısa keçid](https://vt.tiktok.com/ZStjFFFrE/) 47,93 saniyəlik qarlı ralli səhnəsinə aparır. Başlanğıcda dörd avtomobil, tək rəngli yol və çoxüzlü ağaclar var. Son səhnədə ağac kölgələri, təkər izi, işıqlı duman və qarlı çiyinlər bir-birindən seçilir. Üst göstəricilər sürət artanda da oxunur. 12 texnikanın adını müəllifin təsviri ilə tutuşdurdum.

| İşarə · vaxt | Görünən xüsusiyyət | Abşeron səhnəsinə tətbiq prinsipi |
| --- | --- | --- |
| T01 · 9,4 | Procedural noise, dümdüz qarın yerini xırda səth dəyişikliyi tutur | Qum, duz qabığı və buzun bir neçə ölçüdə qeyri-bərabərliyi |
| T02 · 11,7 | Normal maps, təkər naxışları və qar şırımları | Qum tirələri, daş məsamələri, şaxta və yanıq izlərinin mikrorelyefi |
| T03 · 14,3 | Roughness map, parıldayan buzla mat örtük fərqi | Buzun içi, kənar şaxta, yaş sahil, quru qum və kül ayrı parıldayır |
| T04 · 16,6 | Ambient occlusion, ağac və maşın altının qaralması | Qaya, tikili, heyvan və dağıntı altında lokal təmas |
| T05 · 19,2–21,3 | HDRI sky, göyün və dağ işığının birgə dəyişməsi | Mühit işığının açıq səma və günəşlə əlaqəsi |
| T06 · 21,3–24 | Soft shadows, yolun üstünə yumşaq uzun kölgələr düşür | Uzaqlıq və qrafika profilinə uyğun süzgəcli kölgə |
| T07 · 25,3 | Planar reflection, buzlu göldə avtomobilin və səmanın əksi | Yaxındakı dəniz və buz üzərində güzgü bucağı, uzaqda daha ucuz əks |
| T08 · 27,4 | Subsurface scattering, qar kənarlarında dağınıq işıq | Buz kristalı və nazik pərdədə əks işıqdan yaranan rəngli şəffaflıq |
| T09 · 30,7 | Particles, hər təkərdən ayrıca qar sovrulur | Toxunma nöqtəsində sürətə uyğun toz, duz, köpük və köz |
| T10 · 33,2 | Volumetric light, dumanlı havada fənər şüası | Havanı işıqlandıran alov, günəş və mayak işığı |
| T11 · 36–39,4 | Motion blur, sürətdə kənar ağacların uzanması, mərkəzin oxunaqlılığı | Yüksək sürətdə kənar bulanıqlığı, xəritə, nişan, foto və menyuda söndürmək |
| T12 · 39,4–44,4 | Color grade, qızılı işıqlar və göyümtül kölgələr | İşıqlı ləkələri ağartmadan rəng temperaturunu ayırmaq |
| T13 · 3–44,4 | Sabit arxa kamera, yamacın arxasında yolun yenidən açılması, P4-dən P1-ə yüksəlmə, yuxarıda sürət və seqmentlər | Döngədə inersiya, sürətə həssas baxış bucağı, yarışda dörd mövqe və 13 keçid |

## Sərhədlər

Hər iki videoda səthin işıq altında davranışı, təmas, perspektiv və sürət birlikdə dəyişir. Göstərilən kadrlarda bina yanması, partlayış, köz, dağıntı, əjdahanın uçuş qanadları və ya döyüşün səs miksi üzrə yetərli dəlil yoxdur. Həmin mexanikalar üçün əsas V2 tapşırığıdır. Yarış səhnələri, personajlar, musiqi və media faylları oyuna köçürülmür.
